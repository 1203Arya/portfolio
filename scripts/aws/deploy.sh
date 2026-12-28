#!/bin/sh
# Builds the site and puts it on AWS Lambda with a function URL, plus a 5-minute timer that keeps it
# (and the Vercel copy) awake. Uses the signed-in AWS CLI profile; safe to run again.
set -eu
cd "$(dirname "$0")/../.."
export AWS_PROFILE="${AWS_PROFILE:-portfolio}" AWS_REGION="${AWS_REGION:-ap-south-1}" AWS_PAGER=""
NAME=portfolio-site
PINGER=portfolio-keep-warm
OTHER_COPY="${OTHER_COPY:-https://aryaman-sharma-portfolio.vercel.app/api/ask}"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="$NAME-code-$ACCOUNT-$AWS_REGION"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

AWS_BUILD=1 npm run build
cp -r .next/standalone "$WORK/site"
cp -r .next/static "$WORK/site/.next/static"
cp -r public "$WORK/site/public"
# Local env files must never travel with the code.
rm -f "$WORK/site"/.env*
printf '#!/bin/sh\nexec node server.js\n' > "$WORK/site/run.sh"
chmod +x "$WORK/site/run.sh"
(cd "$WORK/site" && zip -qry "$WORK/site.zip" .)

aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null || aws s3 mb "s3://$BUCKET"
aws s3 cp --only-show-errors "$WORK/site.zip" "s3://$BUCKET/site.zip"

role() {
  aws iam get-role --role-name "$1" --query Role.Arn --output text 2>/dev/null && return
  aws iam create-role --role-name "$1" --query Role.Arn --output text --assume-role-policy-document \
    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
  aws iam attach-role-policy --role-name "$1" --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
  sleep 15
}
ROLE=$(role "$NAME-role")

logs() {
  aws logs create-log-group --log-group-name "/aws/lambda/$1" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$1" --retention-in-days 14
}
logs "$NAME"
logs "$PINGER"

if aws lambda get-function --function-name "$NAME" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$NAME" --s3-bucket "$BUCKET" --s3-key site.zip >/dev/null
else
  aws lambda create-function --function-name "$NAME" --runtime nodejs22.x --architectures x86_64 --handler run.sh \
    --role "$ROLE" --memory-size 2048 --timeout 60 --code "S3Bucket=$BUCKET,S3Key=site.zip" \
    --layers "arn:aws:lambda:$AWS_REGION:753240598075:layer:LambdaAdapterLayerX86:25" \
    --environment 'Variables={AWS_LAMBDA_EXEC_WRAPPER=/opt/bootstrap,PORT=8080,HOSTNAME=0.0.0.0,AWS_LWA_INVOKE_MODE=response_stream,AWS_LWA_PASS_THROUGH_PATH=/api/ask,AWS_FUNCTION_URL=1}' >/dev/null
fi
aws lambda wait function-updated-v2 --function-name "$NAME"

if ! aws lambda get-function-url-config --function-name "$NAME" >/dev/null 2>&1; then
  aws lambda create-function-url-config --function-name "$NAME" --auth-type NONE --invoke-mode RESPONSE_STREAM >/dev/null
  aws lambda add-permission --function-name "$NAME" --statement-id public-url --action lambda:InvokeFunctionUrl \
    --principal '*' --function-url-auth-type NONE >/dev/null
  aws lambda add-permission --function-name "$NAME" --statement-id public-url-invoke --action lambda:InvokeFunction \
    --principal '*' --invoked-via-function-url >/dev/null
fi

printf 'export const handler = async () => (await fetch(process.env.TARGET)).status;\n' > "$WORK/index.mjs"
(cd "$WORK" && zip -q pinger.zip index.mjs)
if aws lambda get-function --function-name "$PINGER" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$PINGER" --zip-file "fileb://$WORK/pinger.zip" >/dev/null
else
  aws lambda create-function --function-name "$PINGER" --runtime nodejs22.x --handler index.handler --role "$ROLE" \
    --memory-size 128 --timeout 30 --zip-file "fileb://$WORK/pinger.zip" --environment "Variables={TARGET=$OTHER_COPY}" >/dev/null
fi
aws lambda wait function-updated-v2 --function-name "$PINGER"

RULE=$(aws events put-rule --name "$PINGER" --schedule-expression 'rate(5 minutes)' --query RuleArn --output text)
for fn in "$NAME" "$PINGER"; do
  aws lambda add-permission --function-name "$fn" --statement-id keep-warm --action lambda:InvokeFunction \
    --principal events.amazonaws.com --source-arn "$RULE" >/dev/null 2>&1 || true
done
SITE_ARN=$(aws lambda get-function --function-name "$NAME" --query Configuration.FunctionArn --output text)
PING_ARN=$(aws lambda get-function --function-name "$PINGER" --query Configuration.FunctionArn --output text)
aws events put-targets --rule "$PINGER" --targets \
  '[{"Id":"site","Arn":"'"$SITE_ARN"'","Input":"{\"warm\":true}"},{"Id":"other","Arn":"'"$PING_ARN"'"}]' >/dev/null

aws lambda get-function-url-config --function-name "$NAME" --query FunctionUrl --output text

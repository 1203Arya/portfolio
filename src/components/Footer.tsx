import { person } from "@/content/site";
import { Out } from "./Go";
import css from "./Footer.module.scss";
import { MotionSwitch } from "./MotionSwitch";

export function Footer() {
  return (
    <footer className={css.footer}>
      <p>{person.name}</p>
      <Out href={person.github} className="link">GitHub</Out>
      <Out href={person.linkedin} className="link">LinkedIn</Out>
      <MotionSwitch />
    </footer>
  );
}

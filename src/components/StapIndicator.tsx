// The step indicator above the H1 of the step pages 1b to 8 (spec, "Information architecture"):
// `Stap [n] van [totaal]: [naam]` and, when there is one, a `Vorige stap` link. The wording is
// the spec's own for this component; the number, total, name and previous route are props.
import { ChevronLinks } from './icons';
import { LinkNaar } from './LinkNaar';
import styles from './StapIndicator.module.scss';

type Props = { nummer: number; totaal: number; naam: string; vorige?: string };

export function StapIndicator({ nummer, totaal, naam, vorige }: Props) {
  return (
    <div className={styles.stap}>
      <p className={styles.tekst}>
        Stap {nummer} van {totaal}: {naam}
      </p>
      {vorige !== undefined && (
        <LinkNaar naar={vorige} icon={<ChevronLinks />} iconPosition="start">
          Vorige stap
        </LinkNaar>
      )}
    </div>
  );
}

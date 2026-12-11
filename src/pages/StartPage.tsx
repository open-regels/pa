// Screen 1a, Start (`/`; spec, "1a. Start", after wireframe 01). Static page copy, no API call
// and no step: the start page is not one of the eight steps (erratum E8).
import { LuxParagraph } from '@lux-design-system/components-react';

import { ContentCard } from '../components/ContentCard';
import { KnopLink } from '../components/KnopLink';
import { PageTitle } from '../components/PageTitle';
import styles from './StartPage.module.scss';

const VERWACHTEN = [
  'Inzicht in uw inkomsten',
  'Een schatting van uw belasting',
  'Of u misschien moet bijbetalen',
  'Wat u daarna kunt doen',
];

const GOED_OM_TE_WETEN = [
  'Dit is een schatting. Het is geen aanslag van de Belastingdienst.',
  'We veranderen niets bij uw uitkeringsinstanties of bij de Belastingdienst.',
  'In deze proefversie ziet u voorbeeldgegevens, niet uw eigen gegevens.',
];

function Lijst({ items }: { items: string[] }) {
  return (
    <ul className={styles.lijst}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function StartPage() {
  return (
    <>
      <PageTitle titel="Krijg inzicht in uw belasting over 2026" />
      <LuxParagraph appearance="lead">
        We brengen uw inkomsten en inhoudingen samen en maken een persoonlijke schatting.
      </LuxParagraph>
      <ContentCard titel="Wat kunt u verwachten?">
        <Lijst items={VERWACHTEN} />
      </ContentCard>
      <ContentCard titel="Voor wie is dit?">
        <LuxParagraph>
          Voor mensen die het hele jaar 2026 de AOW-leeftijd hebben, in Nederland wonen en inkomsten
          hebben uit AOW, pensioen of lijfrente.
        </LuxParagraph>
      </ContentCard>
      <ContentCard titel="Goed om te weten">
        <Lijst items={GOED_OM_TE_WETEN} />
      </ContentCard>
      <div>
        <KnopLink naar="/situatie">Start mijn overzicht</KnopLink>
      </div>
      <LuxParagraph appearance="small">
        Indicatieve prognose, geen definitieve belastingaanslag.
      </LuxParagraph>
    </>
  );
}

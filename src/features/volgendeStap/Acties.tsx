// Screen 8's actions: every action the API sends (`acties`), in the API's order, each as an action
// card with its title, its text and its link when it has one. The card's title is a heading under
// the page's H1. Which actions, their order, texts, link texts and addresses are the API's; this
// chooses none of them, by status or by type. A link to a page of this site (`Terug naar het
// begin` → `/`) goes through the router, one to another website is marked as external
// (ActieKaart).
import type { Actie } from '../../api/schemas';
import { ActieKaart } from '../../components/ActieKaart';

export function Acties({ acties }: { acties: Actie[] }) {
  return acties.map((actie) => (
    <ActieKaart
      key={actie.type}
      titel={actie.titel}
      tekst={actie.tekst}
      linkTekst={actie.linkTekst}
      href={actie.href}
    />
  ));
}

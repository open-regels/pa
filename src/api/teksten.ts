// The front end's own error texts, for failures the API cannot describe itself: no answer, no
// connection, an answer that is not a problem, an answer that does not match the contract. They
// become the H1 of the route error screen or the title of a card's error state.
//
// NOT IN THE SPEC: LVG's wording, pending the owner's B1 review (plan, Task 22, "error screen";
// Part 5 final review, Minor 4). Every one of them is here, so the review has one list.

/** The title when the API sent no problem of its own, or the error is not the API's. */
export const ER_GING_IETS_MIS = 'Er ging iets mis';
/** The title when the API did not answer within the client's time limit. */
export const GEEN_ANTWOORD = 'Geen antwoord';
/** The title when the request did not reach the API. */
export const GEEN_VERBINDING = 'Geen verbinding';
/** The title when the answer does not match the contract. */
export const ONVERWACHT_ANTWOORD = 'Onverwacht antwoord';

/** What the citizen can do, with each title above except a lost connection. */
export const LATER_OPNIEUW = 'Probeer het later opnieuw.';
/** What the citizen can do when the request did not reach the API. */
export const VERBINDING_CONTROLEREN = 'Controleer uw internetverbinding en probeer het opnieuw.';

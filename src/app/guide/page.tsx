import type { Metadata } from "next";

export const metadata: Metadata = { title: "Guide des codes douaniers | GAMMA DTI+" };

const destinations = [
  ["1", "Entrepôt fiscal", "DAE", "EA : réception dans un entrepôt fiscal autorisé, en France ou dans un autre État membre."],
  ["2", "Destinataire enregistré", "DAE", "DE : réception en suspension ; pas de stockage ni de réexpédition en suspension au seul titre de cet agrément."],
  ["3", "Destinataire enregistré temporaire", "DAE", "DETO : autorisation limitée, notamment en durée et en quantité."],
  ["4", "Livraison directe", "DAE", "Livraison autorisée chez un client de l’opérateur. Selon les règles nationales ; en France, réservée aux DE."],
  ["5", "Destinataire exonéré", "DAE", "Organisme bénéficiant d’une exonération, par exemple certains organismes internationaux."],
  ["6", "Export", "DAE", "Sortie du territoire fiscal de l’UE ; informations douanières d’exportation nécessaires."],
  ["8", "Destination inconnue", "DAE", "Produits énergétiques uniquement, sans objet pour le vin."],
  ["9", "Destinataire certifié", "DAES", "DC : réception commerciale intracommunautaire en droits acquittés."],
  ["10", "Destinataire certifié temporaire", "DAES", "DCTO : réception sous autorisation temporaire."],
];

export default function GuidePage() {
  return (
    <div className="workbench customs-guide">
      <p className="guide-intro">Comprendre les codes avant de préparer un fichier JSON pour GAMMA2.</p>
      <nav className="guide-shortcuts" aria-label="Sommaire du guide">
        <a href="#submission">Type de document</a><a href="#destination">Type de destination</a><a href="#examples">Cas pratiques</a>
      </nav>

      <section id="submission" aria-labelledby="submission-title">
        <h2 id="submission-title">Type de document</h2>
        <code className="guide-field">Attributes.SubmissionMessageType</code>
        <div className="table-scroll"><table className="data-table">
          <caption className="guide-caption">Régime de circulation</caption>
          <thead><tr><th scope="col">Code</th><th scope="col">Document</th><th scope="col">Utilisation</th></tr></thead>
          <tbody>
            <tr><td><strong>1</strong></td><td>DAE</td><td>Droits suspendus : France, échanges intra-UE et export.</td></tr>
            <tr><td><strong>2</strong></td><td>Obsolète</td><td>Ne pas utiliser.</td></tr>
            <tr><td><strong>3</strong></td><td>DAES</td><td>Droits acquittés : échanges entre professionnels de différents États membres.</td></tr>
          </tbody>
        </table></div>
        <aside className="guide-note"><strong>Suspension ≠ exonération</strong><p>Le paiement de l’accise est différé. La TVA est une question distincte. Un DAES n’exclut pas l’accise dans le pays de destination.</p></aside>
        <p>Le DSA national utilise un modèle distinct : ce n’est pas une valeur supplémentaire de ce champ.</p>
      </section>

      <section id="destination" aria-labelledby="destination-title">
        <h2 id="destination-title">Type de destination</h2>
        <code className="guide-field">SubmittedDraftOfEADESAD.HeaderEadEsad.DestinationTypeCode</code>
        <p>Choisir selon l’agrément du destinataire et le lieu de réception, jamais selon le seul pays.</p>
        <div className="table-scroll"><table className="data-table">
          <caption className="guide-caption">Codes DAE et DAES</caption>
          <thead><tr><th scope="col">Code</th><th scope="col">Destination</th><th scope="col">Document</th><th scope="col">Signification</th></tr></thead>
          <tbody>{destinations.map(([code, label, document, description]) => <tr key={code}><td><strong>{code}</strong></td><th scope="row">{label}</th><td>{document}</td><td>{description}</td></tr>)}</tbody>
        </table></div>
        <aside className="guide-note"><strong>Un client final n’est pas automatiquement un DE.</strong><p>Un numéro d’accise peut correspondre à différentes habilitations. Vérifier le statut et les produits autorisés dans SEED avant de choisir le code.</p></aside>
      </section>

      <section id="examples" aria-labelledby="examples-title">
        <h2 id="examples-title">Cas pratiques pour le vin</h2>
        <div className="guide-examples">
          <article><h3>Entrepôt fiscal français ou allemand</h3><p>Transport en suspension vers l’entrepôt d’un EA.</p><strong>SubmissionMessageType : 1 · DestinationTypeCode : 1</strong></article>
          <article><h3>Destinataire enregistré allemand</h3><p>Transport en suspension vers un DE.</p><strong>SubmissionMessageType : 1 · DestinationTypeCode : 2</strong></article>
          <article><h3>Exportation vers la Chine</h3><p>Transport en suspension destiné à l’exportation.</p><strong>SubmissionMessageType : 1 · DestinationTypeCode : 6</strong></article>
          <article><h3>Vin en droits acquittés vers un DC allemand</h3><p>Échange commercial intra-UE sous DAES.</p><strong>SubmissionMessageType : 3 · DestinationTypeCode : 9</strong></article>
        </div>
      </section>

      <section className="guide-sources" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources officielles</h2>
        <p>Références consultées le 5 novembre 2026.</p>
        <ul>
          <li><a href="https://www.douane.gouv.fr/sites/default/files/uploads/files/2025/Guide%20explicatif%20des%20principales%20erreurs%20en%20DTI%2B.pdf" target="_blank" rel="noreferrer">Guide DTI+ : codes et cohérence des champs (pages 8–9 et 13)</a></li>
          <li><a href="https://www.douane.gouv.fr/demarche/obtenir-lagrement-dentrepositaire-agree" target="_blank" rel="noreferrer">Agrément d’entrepositaire agréé (EA)</a></li>
          <li><a href="https://www.douane.gouv.fr/demarche/obtenir-lagrement-de-destinataire-enregistre" target="_blank" rel="noreferrer">Agrément de destinataire enregistré (DE)</a></li>
          <li><a href="https://www.douane.gouv.fr/demarche/echanger-des-produits-soumis-accises-en-acquitte-avec-un-professionnel-dans-lunion" target="_blank" rel="noreferrer">Échanges en droits acquittés sous DAES</a></li>
          <li><a href="https://ec.europa.eu/taxation_customs/dds2/seed/" target="_blank" rel="noreferrer">Vérifier une habilitation dans SEED</a></li>
        </ul>
      </section>
    </div>
  );
}

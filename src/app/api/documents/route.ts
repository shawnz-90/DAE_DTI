export function PUT() {
  return Response.json({ error: "Les commandes sources sont en lecture seule. Créez un DAE pour les modifier." }, { status: 405, headers: { Allow: "GET" } });
}

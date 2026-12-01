// Vercel Serverless Function: GET /api/reviews
// Holt Bewertung + Rezensionen des Google-Unternehmensprofils über die offizielle Places API (New).
// Benötigt in Vercel (Settings → Environment Variables):
//   GOOGLE_PLACES_API_KEY  – API-Schlüssel mit aktivierter "Places API (New)"
//   GOOGLE_PLACE_ID        – optional; fehlt sie, wird das Profil per Textsuche gefunden
// Antwort wird 24 h im Vercel-CDN zwischengespeichert (≈ 1 Google-Abfrage pro Tag).

const SEARCH_QUERY = 'Kanzen. Signature Beauty, Schwarzwaldstr. 29, 60528 Frankfurt am Main';
const API = 'https://places.googleapis.com/v1';

async function findPlaceId(key) {
  const r = await fetch(API + '/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id' },
    body: JSON.stringify({ textQuery: SEARCH_QUERY, languageCode: 'de' })
  });
  if (!r.ok) throw new Error('searchText ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const id = (await r.json()).places?.[0]?.id;
  if (!id) throw new Error('Profil nicht gefunden');
  console.log('GOOGLE_PLACE_ID (in Vercel eintragen, spart eine Abfrage):', id);
  return id;
}

export function mapPlace(p) {
  return {
    rating: p.rating ? { score: p.rating, count: p.userRatingCount || 0 } : null,
    url: p.googleMapsUri || null,
    reviews: (p.reviews || [])
      .map(v => ({
        name: v.authorAttribution?.displayName || 'Google-Nutzer',
        authorUrl: v.authorAttribution?.uri || null,
        stars: v.rating || 0,
        date: v.relativePublishTimeDescription || '',
        text: (v.text?.text || v.originalText?.text || '').trim(),
        url: v.googleMapsUri || null
      }))
      .filter(v => v.stars > 0)
  };
}

export default async function handler(req, res) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'GOOGLE_PLACES_API_KEY fehlt' });
  }
  try {
    const id = process.env.GOOGLE_PLACE_ID || await findPlaceId(key);
    const r = await fetch(API + '/places/' + encodeURIComponent(id) + '?languageCode=de&regionCode=DE', {
      headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'rating,userRatingCount,reviews,googleMapsUri' }
    });
    if (!r.ok) throw new Error('details ' + r.status + ' ' + (await r.text()).slice(0, 300));
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json(mapPlace(await r.json()));
  } catch (e) {
    console.error(e);
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(502).json({ error: 'Google-Abfrage fehlgeschlagen' });
  }
}

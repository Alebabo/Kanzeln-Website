// Vercel Serverless Function: GET /api/reviews
// Holt Bewertung + Rezensionen des Google-Unternehmensprofils über die offizielle Places API (New).
// Benötigt in Vercel (Settings → Environment Variables):
//   GOOGLE_PLACES_API_KEY  – API-Schlüssel mit aktivierter "Places API (New)"
//   GOOGLE_PLACE_ID        – optional; fehlt sie, wird das Profil per Textsuche gefunden
// Antwort wird 7 Tage im Vercel-CDN zwischengespeichert (≈ 1 Google-Abfrage pro Woche).
// Ausgegeben werden nur 4-/5-Sterne-Rezensionen mit Text, beste zuerst.

const SEARCH_QUERY = 'Kanzen. Signature Beauty, Schwarzwaldstr. 29, 60528 Frankfurt am Main';
const API = 'https://places.googleapis.com/v1';
const MIN_STARS = 4;
const WEEK = 7 * 24 * 60 * 60;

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
      .filter(v => v.stars >= MIN_STARS && v.text)
      .sort((a, b) => b.stars - a.stars || b.text.length - a.text.length)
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
    // Vercel-CDN hält die Antwort eine Woche; Browser fragt jedes Mal beim CDN nach (kein Google-Aufruf).
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=' + WEEK + ', stale-while-revalidate=' + WEEK);
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    return res.status(200).json(mapPlace(await r.json()));
  } catch (e) {
    console.error(e);
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(502).json({ error: 'Google-Abfrage fehlgeschlagen' });
  }
}

// Vercel Serverless Function: GET /api/reviews
// Holt Bewertung + Rezensionen des Google-Unternehmensprofils über die offizielle Places API (New).
// Benötigt in Vercel (Settings → Environment Variables):
//   GOOGLE_PLACES_API_KEY  – API-Schlüssel mit aktivierter "Places API (New)"
//   GOOGLE_PLACE_ID        – optional; fehlt sie, wird das Profil per Textsuche gefunden
// Antwort wird 7 Tage im Vercel-CDN zwischengespeichert (≈ 1 Google-Abfrage pro Woche).
// Ausgegeben werden nur 4-/5-Sterne-Rezensionen mit Text, beste zuerst.
// Google liefert pro Abfrage max. 5 Rezensionen. Deshalb zusätzlich "neueste zuerst" über die
// Legacy Place Details API (reviews_sort=newest); beide Listen werden zusammengeführt.
// Ist die Legacy-API für den Schlüssel nicht aktiv, wird nur die erste Liste genutzt.

const SEARCH_QUERY = 'Kanzen. Signature Beauty, Schwarzwaldstr. 29, 60528 Frankfurt am Main';
const API = 'https://places.googleapis.com/v1';
const MIN_STARS = 4;
const WEEK = 7 * 24 * 60 * 60;
// Nicht anzeigen (Interessenkonflikt / auf Wunsch entfernt). Abgleich auf Teil des Namens, ohne Groß-/Kleinschreibung.
const HIDDEN_AUTHORS = ['zemlin', 'müller-gesser'];
const isHidden = name => HIDDEN_AUTHORS.some(h => name.toLowerCase().includes(h));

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

// Rezensionen aus der Legacy-API (neueste zuerst). Fehler werden ignoriert.
async function fetchNewest(key, id) {
  try {
    const u = 'https://maps.googleapis.com/maps/api/place/details/json?place_id=' + encodeURIComponent(id)
      + '&fields=reviews&reviews_sort=newest&reviews_no_translations=true&language=de&key=' + encodeURIComponent(key);
    const r = await fetch(u);
    const d = await r.json();
    if (d.status !== 'OK') { console.warn('legacy details', d.status, d.error_message || ''); return []; }
    return (d.result?.reviews || []).map(v => ({
      name: v.author_name || 'Google-Nutzer',
      authorUrl: v.author_url || null,
      stars: v.rating || 0,
      date: v.relative_time_description || '',
      text: (v.text || '').trim(),
      url: null
    }));
  } catch (e) {
    console.warn('legacy details', e.message);
    return [];
  }
}

export function mapPlace(p, extra = []) {
  const main = (p.reviews || []).map(v => ({
    name: v.authorAttribution?.displayName || 'Google-Nutzer',
    authorUrl: v.authorAttribution?.uri || null,
    stars: v.rating || 0,
    date: v.relativePublishTimeDescription || '',
    text: (v.text?.text || v.originalText?.text || '').trim(),
    url: v.googleMapsUri || null
  }));
  const seen = new Set();
  return {
    rating: p.rating ? { score: p.rating, count: p.userRatingCount || 0 } : null,
    url: p.googleMapsUri || null,
    reviews: [...main, ...extra]
      .filter(v => {
        const k = v.name.trim().toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .filter(v => v.stars >= MIN_STARS && v.text && !isHidden(v.name))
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
    const newest = await fetchNewest(key, id);
    const raw = await r.clone().json();
    console.log('DEBUG main', JSON.stringify((raw.reviews||[]).map(v=>[v.authorAttribution?.displayName,v.rating,(v.text?.text||v.originalText?.text||'').length])));
    console.log('DEBUG newest', JSON.stringify(newest.map(v=>[v.name,v.stars,v.text.length])));
    // Vercel-CDN hält die Antwort eine Woche; Browser fragt jedes Mal beim CDN nach (kein Google-Aufruf).
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=' + WEEK + ', stale-while-revalidate=' + WEEK);
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    return res.status(200).json(mapPlace(await r.json(), newest));
  } catch (e) {
    console.error(e);
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(502).json({ error: 'Google-Abfrage fehlgeschlagen' });
  }
}

// Bascule WhatsApp test → production (préparée le 12/12/2026)
// Par défaut : DRY-RUN (affiche le plan, ne modifie rien).
// Application : node scripts/switch-wa-prod.mjs --apply --advisor=+966XXXXXXXXX
//
// Ce script :
//   1. remplace le phone_id de TEST (1566609479858411) par le phone_id PROD
//      (711380935382733) dans les 4 nœuds d'envoi des 2 workflows ;
//   2. remplace advisor_numbers (Config conseiller (test)) par le numéro prod ;
//   3. ne change PAS l'état actif/inactif des workflows.
//
// Pré-requis avant --apply :
//   - template nakhla_commande_prete/ar recréé et approuvé ;
//   - numéro prod +966 59 610 1097 vérifié (code_verification_status VERIFIED) ;
//   - numéro du conseiller prod connu et joignable sur WhatsApp.

import { DatabaseSync } from 'node:sqlite';

const APPLY = process.argv.includes('--apply');
const advisorArg = (process.argv.find((a) => a.startsWith('--advisor=')) || '').split('=')[1] || '';

const TEST_PHONE_ID = '1566609479858411';
const PROD_PHONE_ID = '711380935382733';
const WORKFLOWS = ['GDOiIq4ME3ehGXrW', '8u1dTSGlNJ8VKhYy'];
const SEND_NODE_NAMES = [
  'Envoyer fiche AR au conseiller (WhatsApp)',
  'Envoyer template repli (131047)',
  'WhatsApp Cloud API — envoyer message',
  'WhatsApp Cloud API — template repli',
];

const db = new DatabaseSync('C:/Users/BY 4/.n8n/database.sqlite', { readOnly: true });
const key = db.prepare("SELECT apiKey FROM user_api_keys WHERE label='opencode-mcp-2026'").get().apiKey;
db.close();
const H = { 'X-N8N-API-KEY': key, 'Content-Type': 'application/json' };

if (APPLY && !/^\+?[0-9]{8,15}$/.test(advisorArg)) {
  console.error('Refus : --advisor=<numéro international> requis pour --apply.');
  process.exit(1);
}

// Meta interdit qu'un numéro WABA s'écrive à lui-même (erreur 131021).
const PROD_E164 = '966596101097'; // +966 59 610 1097 (numéro expéditeur prod)
if (APPLY && advisorArg.replace(/\D/g, '') === PROD_E164) {
  console.error('Refus : le numéro conseiller ne peut pas être le numéro expéditeur prod (+966 59 610 1097) — Meta renvoie 131021.');
  process.exit(1);
}

let totalChanges = 0;

for (const id of WORKFLOWS) {
  const wf = await (await fetch(`http://localhost:5678/api/v1/workflows/${id}`, { headers: H })).json();
  const nodes = wf.nodes;
  const changes = [];

  for (const n of nodes) {
    const p = n.parameters || {};
    if (typeof p.url === 'string' && p.url.includes(TEST_PHONE_ID) && SEND_NODE_NAMES.includes(n.name)) {
      changes.push(`  ${n.name} : URL ${TEST_PHONE_ID} → ${PROD_PHONE_ID}`);
      p.url = p.url.split(TEST_PHONE_ID).join(PROD_PHONE_ID);
    }
    if (n.name === 'Config conseiller (test)') {
      const adv = n.parameters?.assignments?.assignments?.find((a) => a.name === 'advisor_numbers');
      if (adv) {
        const old = adv.value;
        changes.push(`  Config conseiller (test) : advisor_numbers ${old} → ${advisorArg || '<à fournir>'}`);
        if (APPLY && advisorArg) adv.value = advisorArg.replace(/^\+/, '');
      }
    }
  }

  console.log(`\n${wf.name} (${id})`);
  console.log(changes.length ? changes.join('\n') : '  (aucun changement)');
  totalChanges += changes.length;

  if (APPLY && changes.length) {
    const res = await fetch(`http://localhost:5678/api/v1/workflows/${id}`, {
      method: 'PUT',
      headers: H,
      body: JSON.stringify({ name: wf.name, nodes, connections: wf.connections, settings: wf.settings || { executionOrder: 'v1' } }),
    });
    console.log(`  PUT ${res.status}`);
  }
}

console.log(`\nTotal : ${totalChanges} changement(s) — ${APPLY ? 'APPLIQUÉ' : 'DRY-RUN (rien modifié)'}`);

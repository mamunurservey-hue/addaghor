// Expressive, warm illustrated human-portrait SVG avatars (anonymous yet deeply human)
window.AddaAvatars = (() => {
  const PERSONAS = [
    { id: 'avatar-1', label: 'Aarav', bg: '#E6EFEA', skin: '#E5B28A', hair: '#2A221E', shirt: '#1E5649', style: 'short', acc: 'glasses', smile: 'warm' },
    { id: 'avatar-2', label: 'Nabila', bg: '#F7E5DD', skin: '#D99E76', hair: '#241B17', shirt: '#C45D3B', style: 'bun', acc: 'earrings', smile: 'bright' },
    { id: 'avatar-3', label: 'Rafi', bg: '#EFE7D6', skin: '#C6895E', hair: '#1E1A18', shirt: '#B88332', style: 'curly', acc: 'headphones', smile: 'chill' },
    { id: 'avatar-4', label: 'Tania', bg: '#E4ECEC', skin: '#ECC09B', hair: '#3B2820', shirt: '#2E6B5E', style: 'bob', acc: 'scarf', smile: 'warm' },
    { id: 'avatar-5', label: 'Megh', bg: '#F3E4E6', skin: '#DFAA83', hair: '#221C1A', shirt: '#9A4E62', style: 'long', acc: 'glasses', smile: 'gentle' },
    { id: 'avatar-6', label: 'Zahin', bg: '#E8EDE3', skin: '#B97B52', hair: '#1A1614', shirt: '#3B5E4D', style: 'wavy', acc: 'none', smile: 'bright' },
    { id: 'avatar-7', label: 'Farhana', bg: '#F5EAD9', skin: '#E8B791', hair: '#2C1F1A', shirt: '#A86734', style: 'hijab', acc: 'none', smile: 'warm' },
    { id: 'avatar-8', label: 'Siam', bg: '#E3EAEF', skin: '#D0946B', hair: '#241D1A', shirt: '#34556B', style: 'short', acc: 'headphones', smile: 'chill' },
    { id: 'avatar-9', label: 'Orpa', bg: '#F6E6DC', skin: '#C4855C', hair: '#1E1715', shirt: '#BA5A44', style: 'curly', acc: 'earrings', smile: 'bright' },
    { id: 'avatar-10', label: 'Shanto', bg: '#E7EFE8', skin: '#E6B58D', hair: '#33251E', shirt: '#28594C', style: 'wavy', acc: 'scarf', smile: 'gentle' },
    { id: 'avatar-11', label: 'Noor', bg: '#F1E8DF', skin: '#D49A72', hair: '#211A17', shirt: '#8C6239', style: 'hijab', acc: 'glasses', smile: 'warm' },
    { id: 'avatar-12', label: 'Kabir', bg: '#EBE6EE', skin: '#AD714B', hair: '#191513', shirt: '#4E5869', style: 'short', acc: 'beard', smile: 'warm' }
  ];

  function renderSvg(id = 'avatar-1', size = 44) {
    const p = PERSONAS.find((x) => x.id === id) || PERSONAS[0];

    let hairBack = '';
    let hairFront = '';
    if (p.style === 'bun') {
      hairBack = `<circle cx="32" cy="12" r="7" fill="${p.hair}"/><ellipse cx="32" cy="24" rx="14" ry="13" fill="${p.hair}"/>`;
      hairFront = `<path d="M19 25c2-8 10-12 20-9 3 1 5 4 6 8-4-4-10-5-16-4-4 1-7 3-10 5z" fill="${p.hair}"/>`;
    } else if (p.style === 'long') {
      hairBack = `<path d="M16 24c0-10 7-15 16-15s16 5 16 15v21c0 3-3 5-6 4H22c-3 1-6-1-6-4V24z" fill="${p.hair}"/>`;
      hairFront = `<path d="M19 24c2-8 8-11 15-10 6 1 10 5 11 10-4-4-9-6-15-5-5 1-8 2-11 5z" fill="${p.hair}"/>`;
    } else if (p.style === 'bob') {
      hairBack = `<path d="M16 25c0-10 7-15 16-15s16 5 16 15v12c0 3-2 4-5 4H21c-3 0-5-1-5-4V25z" fill="${p.hair}"/>`;
      hairFront = `<path d="M18 24c3-7 9-10 16-9 5 1 9 4 11 9-4-3-9-4-14-4-5 0-9 1-13 4z" fill="${p.hair}"/>`;
    } else if (p.style === 'curly') {
      hairBack = `<circle cx="20" cy="20" r="7" fill="${p.hair}"/><circle cx="27" cy="14" r="7" fill="${p.hair}"/><circle cx="36" cy="14" r="7" fill="${p.hair}"/><circle cx="44" cy="20" r="7" fill="${p.hair}"/><circle cx="19" cy="27" r="5" fill="${p.hair}"/><circle cx="45" cy="27" r="5" fill="${p.hair}"/>`;
      hairFront = `<path d="M20 22c3-5 8-7 13-6 5 0 9 3 11 6-4-2-8-3-12-3-5 0-9 1-12 3z" fill="${p.hair}"/>`;
    } else if (p.style === 'wavy') {
      hairBack = `<ellipse cx="32" cy="21" rx="14" ry="12" fill="${p.hair}"/>`;
      hairFront = `<path d="M19 24c1-7 7-11 15-10 6 1 10 4 11 10-4-3-8-5-13-4-5 0-9 2-13 4z" fill="${p.hair}"/>`;
    } else if (p.style === 'hijab') {
      hairBack = `<path d="M15 27c0-11 7-17 17-17s17 6 17 17v19c0 4-4 7-9 7H24c-5 0-9-3-9-7V27z" fill="${p.shirt}"/>`;
      hairFront = `<path d="M18 27c0-9 6-14 14-14s14 5 14 14c-2-5-7-9-14-9s-12 4-14 9z" fill="${p.shirt}" opacity="0.9"/>`;
    } else {
      hairBack = `<ellipse cx="32" cy="22" rx="13.5" ry="11.5" fill="${p.hair}"/>`;
      hairFront = `<path d="M19 24c2-7 8-10 15-9 5 1 9 4 10 9-4-3-8-4-13-4-4 0-8 1-12 4z" fill="${p.hair}"/>`;
    }

    let accSvg = '';
    if (p.acc === 'glasses') {
      accSvg = `<g stroke="#2B2420" stroke-width="1.6" fill="rgba(255,255,255,0.22)">
        <circle cx="26.5" cy="29.5" r="4.2"/>
        <circle cx="37.5" cy="29.5" r="4.2"/>
        <path d="M30.7 29.5h2.6" fill="none"/>
      </g>`;
    } else if (p.acc === 'headphones') {
      accSvg = `<g fill="none">
        <path d="M16 29c0-10 7-17 16-17s16 7 16 17" stroke="#2D2622" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="13.5" y="26" width="4.5" height="9" rx="2.2" fill="#C45D3B"/>
        <rect x="46" y="26" width="4.5" height="9" rx="2.2" fill="#C45D3B"/>
      </g>`;
    } else if (p.acc === 'scarf') {
      accSvg = `<path d="M21 44c4 3 18 3 22 0l2 5c-6 3-20 3-26 0l2-5z" fill="#D9A75A"/>`;
    } else if (p.acc === 'earrings') {
      accSvg = `<circle cx="19.5" cy="34.5" r="1.5" fill="#D9A75A"/><circle cx="44.5" cy="34.5" r="1.5" fill="#D9A75A"/>`;
    } else if (p.acc === 'beard') {
      accSvg = `<path d="M22 33c1 6 5 9 10 9s9-3 10-9c-2 3-5 4.5-10 4.5S24 36 22 33z" fill="${p.hair}" opacity="0.82"/>`;
    }

    const smilePath =
      p.smile === 'bright'
        ? '<path d="M27.5 35.2c1.4 2.4 7.6 2.4 9 0" stroke="#4A2D22" stroke-width="1.7" stroke-linecap="round" fill="none"/>'
        : p.smile === 'chill'
        ? '<path d="M28.5 35.8c2 1.2 5.2 1.1 7.2-0.3" stroke="#4A2D22" stroke-width="1.6" stroke-linecap="round" fill="none"/>'
        : '<path d="M28 35.4c1.6 1.8 6.4 1.8 8 0" stroke="#4A2D22" stroke-width="1.6" stroke-linecap="round" fill="none"/>';

    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="${p.bg}"/>
      ${hairBack}
      <path d="M14 58c2-10 9-14 18-14s16 4 18 14" fill="${p.shirt}"/>
      <rect x="28" y="38" width="8" height="8" rx="3.5" fill="${p.skin}"/>
      <circle cx="20.5" cy="31" r="2.6" fill="${p.skin}"/>
      <circle cx="43.5" cy="31" r="2.6" fill="${p.skin}"/>
      <rect x="20.5" y="18" width="23" height="23.5" rx="11.5" fill="${p.skin}"/>
      <circle cx="24" cy="33.5" r="2.2" fill="#D97B6C" opacity="0.22"/>
      <circle cx="40" cy="33.5" r="2.2" fill="#D97B6C" opacity="0.22"/>
      <circle cx="27" cy="29.5" r="1.6" fill="#231B17"/>
      <circle cx="37" cy="29.5" r="1.6" fill="#231B17"/>
      <path d="M32 30.5v2.6" stroke="#8C5B3E" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>
      ${smilePath}
      ${hairFront}
      ${accSvg}
    </svg>`;
  }

  return { PERSONAS, renderSvg };
})();

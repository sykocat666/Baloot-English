/* =====================================================================
   ۱. پیکربندی آیکون و Web App Manifest
   ===================================================================== */
function setupWebAppManifest() {
  try {
    const iconUrl = new URL('coloredlogowbg.png', window.location.href).href;
    const manifestObj = {
      name: 'بلوط | بانک تمرین زبان انگلیسی',
      short_name: 'بلوط',
      start_url: '.',
      display: 'standalone',
      background_color: '#FAF8F5',
      theme_color: '#3F6212',
      icons: [
        { src: iconUrl, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: iconUrl, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
      ]
    };
    const blob = new Blob([JSON.stringify(manifestObj)], { type: 'application/json' });
    const manifestLink = document.getElementById('dynamic-manifest');
    if (manifestLink) {
      manifestLink.href = URL.createObjectURL(blob);
    }
  } catch (err) {
    console.warn('Manifest setup skipped:', err);
  }
}


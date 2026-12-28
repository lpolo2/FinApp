// Render supplies this public URL automatically; it is not a credential or API key.
function socialMetadata(html, serviceUrl, filename) {
  if (!serviceUrl) return html;
  const url = new URL(serviceUrl);
  if (
    url.protocol !== 'https:' ||
    !/^[a-z0-9-]+\.onrender\.com$/.test(url.hostname) ||
    url.username ||
    url.password ||
    url.port
  )
    throw Error('Expected the public HTTPS URL assigned by Render.');
  const page = filename === 'index.html' ? '/' : '/' + filename.replace(/\.html$/, '');
  return html
    .replace(
      'content="/static/social-preview.png"',
      `content="${url.origin}/static/social-preview.png"`,
    )
    .replace(
      '</head>',
      `<meta property="og:url" content="${url.origin}${page}" /><meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" /></head>`,
    );
}
module.exports = { socialMetadata };

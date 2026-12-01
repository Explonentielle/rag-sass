/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ex-`experimental.serverComponentsExternalPackages`, stable depuis Next 15.
  serverExternalPackages: ['pdf-parse', 'mammoth', '@elastic/elasticsearch'],
  // Le contournement webpack (cache disque coupé en dev, pour un dossier
  // synchronisé par OneDrive) a été retiré avec le passage à Next 16
  // (docs/roadmap.md item 91) : le projet est sorti de OneDrive, et une
  // configuration webpack ferait échouer `next build`, qui utilise
  // maintenant Turbopack.
};

module.exports = nextConfig;

// Permite que Metro use la capa compartida que está fuera de la carpeta del móvil.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const compartido = path.resolve(__dirname, '../shared');

config.watchFolders = [compartido];
// Las dependencias de ../shared (zod) se resuelven desde mobile/node_modules.
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
config.resolver.extraNodeModules = { zod: path.resolve(__dirname, 'node_modules/zod') };

module.exports = config;

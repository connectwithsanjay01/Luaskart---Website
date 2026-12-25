// Source assets live outside version control. Override the locations with
// environment variables if your folders differ from the defaults.
import path from 'node:path';

const root = process.cwd();
export const MODEL_SOURCE = process.env.MODEL_SOURCE_DIR ?? path.join(root, 'LuasKart - 3D Designs');
export const RESOURCE_SOURCE = process.env.RESOURCE_SOURCE_DIR ?? path.join(root, 'Resources');
export const ENVIRONMENT_SOURCE = process.env.ENVIRONMENT_SOURCE_DIR ?? path.join(RESOURCE_SOURCE, 'Environment');
export const MODELS_OUT = path.join(root, 'public/models');
export const IMAGES_OUT = path.join(root, 'public/images');
export const FONTS_OUT = path.join(root, 'public/fonts');

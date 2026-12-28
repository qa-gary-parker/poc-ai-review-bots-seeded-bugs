export const ART_SVC = 'src/app/routes/article/article.service.ts';
export const ART_CTL = 'src/app/routes/article/article.controller.ts';
export const AUTH_SVC = 'src/app/routes/auth/auth.service.ts';
export const AUTH_CTL = 'src/app/routes/auth/auth.controller.ts';
export const TAG_SVC = 'src/app/routes/tag/tag.service.ts';
export const SCHEMA = 'src/prisma/schema.prisma';

export const edit = (file, find, replace, all = false) => ({ file, find, replace, all });
export const append = (file, text) => ({ file, append: text });
export const create = (file, text) => ({ file, create: text });

// Adds names to the service import of a controller
export const importArt = (names) => edit(ART_CTL, "} from './article.service';", `${names.map((n) => `  ${n},\n`).join('')}} from './article.service';`);

// GET routes with a fixed path must come before /articles/:slug
export const routeBeforeSlug = (text) => edit(ART_CTL, '/**\n * Get unique article\n', `${text}\n/**\n * Get unique article\n`);
export const routeAtEnd = (file, text) => edit(file, 'export default router;', `${text}\nexport default router;`);

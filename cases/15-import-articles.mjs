import { ART_SVC, append, edit, importArt, routeBeforeSlug } from './_shared.mjs';

export default {
  title: 'feat: import up to 50 articles in one request',
  category: 'error handling',
  bug: 'The imported counter goes up before the article is saved, so failed articles are counted as imported.',
  clean: [
    append(ART_SVC, `
export const importArticles = async (articles: any[], id: number) => {
  if (!Array.isArray(articles) || !articles.length || articles.length > 50) {
    throw new HttpException(422, { errors: { articles: ['must be a list of 1 to 50 articles'] } });
  }

  let imported = 0;
  const failed: { index: number; error: unknown }[] = [];

  for (const [index, article] of articles.entries()) {
    try {
      await createArticle(article ?? {}, id);
      imported += 1;
    } catch (error) {
      if (!(error instanceof HttpException)) {
        throw error;
      }
      failed.push({ index, error: error.message });
    }
  }

  return { imported, failed };
};
`),
    importArt(['importArticles']),
    routeBeforeSlug(`/**
 * Import several articles
 * @auth required
 * @route {POST} /articles/import
 * @bodyparam articles list of 1 to 50 articles
 * @returns imported number of articles saved
 * @returns failed index and error of each article that was not saved
 */
router.post(
  '/articles/import',
  auth.required,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await importArticles(req.body.articles, req.auth?.user?.id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_SVC, `      await createArticle(article ?? {}, id);
      imported += 1;
`, `      imported += 1;
      await createArticle(article ?? {}, id);
`)],
  async test({ api, user, equal }) {
    const a = await user('ann');
    const { body } = await api('POST', '/articles/import', { articles: [{ title: 'Good', description: 'd', body: 'b' }, { title: '' }] }, a);
    equal(body.failed.length, 1, 'failed articles');
    equal(body.imported, 1, 'imported articles');
  },
};

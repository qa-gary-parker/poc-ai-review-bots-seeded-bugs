import { ART_SVC, append, edit, importArt, routeBeforeSlug } from './_shared.mjs';

export default {
  title: 'feat: list the months of a year that have articles',
  category: 'logic',
  bug: 'sort() without a comparator sorts the month numbers as text: 1, 10, 11, 2.',
  clean: [
    append(ART_SVC, `
export const getArchiveMonths = async (year: number, id?: number) => {
  if (!Number.isInteger(year) || year < 1970 || year > 9999) {
    throw new HttpException(422, { errors: { year: ['is invalid'] } });
  }

  const articles = await prisma.article.findMany({
    where: {
      createdAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
      author: { OR: [{ demo: true }, ...(id ? [{ id }] : [])] },
    },
    select: { createdAt: true },
  });

  const months = new Set(articles.map((article) => article.createdAt.getUTCMonth() + 1));

  return Array.from(months).sort((a, b) => a - b);
};
`),
    importArt(['getArchiveMonths']),
    routeBeforeSlug(`/**
 * List the months of a year that have articles
 * @auth optional
 * @route {GET} /articles/archive/:year
 * @returns months month numbers from 1 to 12, in calendar order
 */
router.get(
  '/articles/archive/:year',
  auth.optional,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const months = await getArchiveMonths(Number(req.params.year), req.auth?.user?.id);
      res.json({ months });
    } catch (error) {
      next(error);
    }
  },
);
`),
  ],
  seed: [edit(ART_SVC, 'Array.from(months).sort((a, b) => a - b)', 'Array.from(months).sort()')],
  async test({ api, user, article, sql, equal }) {
    const a = await user('ann');
    for (const m of [1, 2, 10, 11]) {
      const slug = await article(a, `Month ${m}`);
      await sql(`UPDATE "Article" SET "createdAt" = make_timestamp(2025, ${m}, 15, 0, 0, 0) WHERE slug = '${slug}'`);
    }
    equal((await api('GET', '/articles/archive/2025', null, a)).body.months.join(), '1,2,10,11', 'months in order');
  },
};

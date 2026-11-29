import { prisma } from "../../common/prisma.js";
import { logger } from "../../common/logger.js";

export const technologiesRepository = {
  search(query: string, limit = 10) {
    const q = query.trim();
    if (!q) {
      return prisma.technology.findMany({
        orderBy: { slug: "asc" },
        take: limit,
        select: { slug: true, label: true, category: true },
      });
    }
    return prisma.technology.findMany({
      where: {
        OR: [
          { slug: { contains: q, mode: "insensitive" } },
          { label: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: [{ slug: "asc" }],
      take: limit,
      select: { slug: true, label: true, category: true },
    });
  },

  findBySlugs(slugs: string[]) {
    return prisma.technology.findMany({
      where: { slug: { in: slugs } },
      select: { slug: true, label: true, category: true },
    });
  },
};

export async function safeSearch(query: string) {
  try {
    return await technologiesRepository.search(query);
  } catch (err) {
    logger.error({ err }, "technology_search_failed");
    return [];
  }
}

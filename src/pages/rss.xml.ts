import mdxRenderer from "@astrojs/mdx/server.js"
import preactRenderer from "@astrojs/preact/server.js"
import rss, { type RSSFeedItem } from "@astrojs/rss"
import type { APIContext } from "astro"
import { experimental_AstroContainer } from "astro/container"
import { render } from "astro:content"
import { format, formatISO } from "date-fns"
import { transform, walk } from "ultrahtml"
import sanitize from "ultrahtml/transformers/sanitize"

import { londonTz } from "@/lib"
import { getPosts } from "@/lib/server"

export async function GET(context: APIContext) {
  if (!context.site) {
    throw new Error(`${context.site} is falsey`)
  }

  const siteUrl = context.site.toString()

  const container = await experimental_AstroContainer.create()
  container.addServerRenderer({ renderer: mdxRenderer, name: "MDX" })
  container.addServerRenderer({ renderer: preactRenderer, name: "preact" })

  return rss({
    xmlns: {
      atom: "http://www.w3.org/2005/Atom",
      "yuo-be": "http://blog.yuo.be/rss/2026",
    },
    title: "Reupen’s blog",
    description:
      "A blog about computing, tech, programming, photography and more.",
    site: context.site,
    stylesheet: "/rss.xsl",
    customData: `<language>en-gb</language>
<atom:link href="${new URL("rss.xml", context.site)}" rel="self" type="application/rss+xml" />
<atom:link href="https://pubsubhubbub.appspot.com/" rel="hub"/>`,
    items: await Promise.all(
      (await getPosts()).slice(0, 50).map((post) =>
        (async (): Promise<RSSFeedItem> => ({
          title: post.data.title,
          pubDate: post.data.publishedAt ?? post.data.date,
          description: post.data.excerpt,
          link: `/${post.data.originalId ?? post.id}/`,
          customData: `<yuo-be:pubDateIso>${formatISO(post.data.date, {
            representation: "date",
            in: londonTz,
          })}</yuo-be:pubDateIso>
<yuo-be:pubDateFormatted>${format(post.data.date, "d MMMM yyyy", { in: londonTz })}</yuo-be:pubDateFormatted>`,
          content: await transform(
            await container.renderToString((await render(post)).Content),
            [
              async (node) => {
                await walk(node, (node) => {
                  if (node.attributes?.href)
                    node.attributes.href = node.attributes.href.replaceAll(
                      /^\//g,
                      siteUrl,
                    )

                  if (node.attributes?.src)
                    node.attributes.src = node.attributes.src.replaceAll(
                      /^\//g,
                      siteUrl,
                    )

                  if (node.attributes?.srcset)
                    node.attributes.srcset = node.attributes.srcset.replaceAll(
                      /(^|, )\//g,
                      `$1${siteUrl}`,
                    )
                })
                return node
              },
              sanitize({ dropElements: ["script", "style"] }),
            ],
          ),
        }))(),
      ),
    ),
  })
}

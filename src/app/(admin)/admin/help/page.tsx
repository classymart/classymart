import { requireAdminPage } from "@/lib/auth/requireAdmin";
import guide from "@/content/maintainer-guide-bn.json";

export const dynamic = "force-dynamic";

type Block =
  | { p: string }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { head: string[]; rows: string[][] } };

export default async function HelpPage() {
  await requireAdminPage();

  return (
    <article className="max-w-3xl pb-12 pt-4 md:pt-0">
      <h1 className="mb-2 text-2xl font-bold">{guide.title}</h1>
      <p className="mb-8 text-muted-foreground">{guide.intro}</p>

      {guide.sections.map((section) => (
        <section key={section.heading} className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{section.heading}</h2>
          <div className="space-y-3">
            {(section.blocks as Block[]).map((block, i) => {
              if ("p" in block) return <p key={i}>{block.p}</p>;
              if ("ul" in block) {
                return (
                  <ul key={i} className="list-disc space-y-1.5 pl-6">
                    {block.ul.map((li) => <li key={li}>{li}</li>)}
                  </ul>
                );
              }
              if ("ol" in block) {
                return (
                  <ol key={i} className="list-decimal space-y-1.5 pl-6">
                    {block.ol.map((li) => <li key={li}>{li}</li>)}
                  </ol>
                );
              }
              return (
                <div key={i} className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[34rem] text-left text-sm">
                    <thead className="bg-white/5">
                      <tr>
                        {block.table.head.map((h) => (
                          <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.table.rows.map((row) => (
                        <tr key={row[0]} className="border-t border-white/10 align-top">
                          {row.map((cell, c) => (
                            <td key={c} className="px-3 py-2">{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </article>
  );
}

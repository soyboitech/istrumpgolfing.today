# Is Trump Golfing Today?

**[istrumpgolfing.today](https://istrumpgolfing.today)** documents the tax dollars spent on President Trump's trips to his own golf clubs and resorts: how often he goes, where he stays, and what it costs the public to get him there and protect him.

> "I'm going to be working for you, I'm not going to have time to go play golf."
>
> Donald Trump, campaign rally in Virginia, August 8, 2016 ([Politico](https://www.politico.com/story/2017/02/trump-obama-golf-235217), [Snopes](https://www.snopes.com/trump-obama-golf/))

He said that while criticizing how much golf President Obama played. Obama played [333 rounds in eight years](https://www.golfchannel.com/news/article-golf-central-blog-obamas-final-tally-333-rounds-golf-potus). Trump spent 293 days at his golf courses in his first term alone, [by HuffPost's count](https://istrumpgolfing.today/comparison/), and this site keeps the count for his second term.

It wasn't a one-off remark:

- "I would rarely leave the White House because there's so much work to be done." ([The Hill, June 2015](https://thehill.com/blogs/in-the-know/245884-trump-i-would-rarely-leave-the-white-house/))
- "Can you believe that, with all of the problems and difficulties facing the U.S., President Obama spent the day playing golf. Worse than Carter" ([tweet, October 2014](https://x.com/realdonaldtrump/status/521813597799067648))

How a president spends his time and public money is a matter of public interest. The project is non-partisan, and its goal is transparency, not advocacy: every number should be something you can check.

## What the site shows

- **Today:** whether he has been logged at one of his golf clubs today.
- **[The cost](https://istrumpgolfing.today/cost-breakdown/):** an estimate for every trip, with low, central and high figures.
- **[The comparison](https://istrumpgolfing.today/comparison/):** his golf next to earlier presidents'.
- **[The method](https://istrumpgolfing.today/about/):** what counts, what doesn't, what we don't know, and every correction.

## What taxpayers are paying for

When the president spends a weekend at Mar-a-Lago or Bedminster, the public pays for Air Force One and its support flights, the Secret Service, Coast Guard patrols off coastal properties, and the travel, lodging and meals of the staff who go with him. Those costs don't depend on whether he picks up a club, so the site charges whole trips, not rounds of golf. The central estimate covers trips with at least one golf day.

The starting point is the Government Accountability Office's audit of presidential travel, [GAO-19-178](https://www.gao.gov/products/gao-19-178). It counted $13.6 million for four trips to Mar-a-Lago in early 2017, about $3.4 million each. Other destinations use those figures scaled by flying time, or published estimates and records. Every rate and its source is in [`data/costModel.ts`](data/costModel.ts).

These are modeled costs, not itemized receipts, so the site gives a range. The low figure counts only trips with golf reported or a long daytime visit logged, at the lowest rates; the high figure counts every trip with any day at one of his clubs, at the highest.

The estimate is in 2017 dollars, the year GAO measured. It leaves out salaries, classified costs, and outings to his club near Washington, which usually go by motorcade.

## How days are counted

A scheduled job reads the [Factbase presidential calendar](https://rollcall.com/factbase/trump/topic/calendar/) from Roll Call, which combines the White House schedule with the press pool's log of where he went. Some days, mostly early in the term, come from news reports instead.

- A golf day is a day he is logged at one of his golf clubs, or golf is reported. Being at a club isn't proof that he played, because the White House rarely says.
- Each day is graded by its evidence: golf reported, a logged daytime visit, a day at a club resort, or a short or partly logged visit.
- Evening-only visits, such as a dinner or a fundraiser, are tracked separately and not counted as golf days.
- Days spent only at Mar-a-Lago, which has no golf course, don't count as golf days.
- Plans don't count. For today, only what the press pool has logged is used.
- Some trips also included official business. They are charged in full, and the cost page shows their share so you can take it out.

## What we don't know

- Whether he played, on days when no golf was reported. Some daytime visits are for lunch, meetings or events.
- His scores, or how many holes he played. The White House doesn't say, and the site doesn't guess.
- Whether the calendar is complete. A visit nobody logged is missing until someone reports it.
- The true cost of any single trip.

The [About page](https://istrumpgolfing.today/about/) has the full rules, limits and corrections log.

## Use the data

- [`stats.json`](https://istrumpgolfing.today/stats.json): current totals and recent days
- [`golf-days.csv`](https://istrumpgolfing.today/golf-days.csv): every day at a club, with its evidence
- [`corrections.json`](https://istrumpgolfing.today/corrections.json): days that were removed, relabelled or added late

## Run it yourself

You need Node 20.9 or newer.

```bash
npm install
npm run dev
```

The site is built with Next.js and exported as static files with `npm run build`. Run the checks with `npm test`, `npm run type-check` and `npm run lint`.

The calendar itself isn't in this repository. To preview an update of the golf days, download it first (this needs `curl` and `jq`):

```bash
npm run fetch
npm run sync:preview
```

## Found a mistake?

Open an issue or email [mail@istrumpgolfing.today](mailto:mail@istrumpgolfing.today). A primary source helps most: a photo, a pool report or a news article that confirms or disputes a date. Corrections are logged publicly.

# Football transfer data

`transfers.json` is the final dataset the game uses: **190 transfers of 171 players**, enough for the **38 daily sets** in `daily.json`. `clubs.json` supplies names and colors for the 82 clubs involved. The two larger CSV files below are for finding candidates and are not shipped with the game.

### How a transfer gets into the final dataset

- The player is widely known, judged by how many Wikipedia language editions cover them.
- Wikipedia states a euro fee for that move, and it is within about 6% of the archive's fee. The first 45 transfers were checked the same way against up to two datasets, but some appear in only one.
- The fee is the initial fee where a source separates it from bonuses. Player swaps, partial ownership and unclear cases were left out.
- `reportedFeeEurM` is Wikipedia's figure and `feeEurM` is the same figure rounded to €1m for play. `feeSource` links to the exact page version. The original news reports behind Wikipedia have not been checked.
- There is a Wikimedia Commons photo under a public domain, CC0, CC BY or CC BY-SA license, with its author recorded.

Dates come from Wikipedia or the archive's effective date, so treat them as approximate. Club colors were entered by hand.

To add days, append transfers to `transfers.json` and new sets of five IDs to the end of `daily.json`. Never reorder existing sets, because each date uses a fixed position in the list.

## Popular clubs in the top five leagues

[`top-five-transfers.csv`](top-five-transfers.csv) contains **13,238 moves** involving at least one of the **41 clubs** in [`top-five-clubs.csv`](top-five-clubs.csv). The selection uses fan following, historical prominence and recent European competition as editorial criteria. League labels group the clubs by their traditional top flight, so the dataset also covers seasons when a selected club played in a lower division.

| Direction | Records |
| --- | ---: |
| To a selected club | 6,293 |
| From a selected club | 4,889 |
| Between two selected clubs | 2,056 |

The other club can be from any league. Moves between two selected clubs appear once. The export excludes moves after the snapshot cutoff of 2026-07-11, same-ID moves and non-club statuses. It retains moves involving distinct reserve or youth team IDs, plus positive, zero and unknown fees. Filter `fee_eur > 0` for the **3,712** records with positive fees.

The export preserves the archive fields and adds `featured_direction` plus the selected club's display name and league on each matching side. From the project root, run `python3 scripts/build-top-five-transfers.py` to rebuild it from the local archive and roster.

## Full transfer archive

`transfer-archive.csv.gz` is a UTF-8 CSV for research and finding candidates for future rounds. It contains **175,165 unique records** for **23,379 players** and is stored outside the browser bundle.

| Fee in source | Records |
| --- | ---: |
| Positive | 17,554 |
| Zero | 96,085 |
| Unknown (blank) | 61,526 |

Transfer dates run from 1993-07-01 to 2030-06-30. The publisher says the snapshot contains transfers announced through 2026-07-11. Later effective dates include scheduled moves and should be filtered out when analyzing completed activity. The source also includes youth moves, loan activity and statuses such as `Without Club` and `Retired`. It does not supply transfer types in this export. A zero fee is the source's recorded amount and can occur on records such as loan returns.

## Fields

| Fields | Meaning |
| --- | --- |
| `transfer_id` | Stable key built from player ID, transfer date, origin ID and destination ID. |
| `player_id`, `player_name`, `player_profile_url` | Transfermarkt player ID, name and profile link. |
| `transfer_date`, `season` | ISO effective date and upstream season label such as `17/18`. |
| `from_club_id`, `from_club_name`, `to_club_id`, `to_club_name` | Upstream IDs and names for the origin and destination. IDs can also represent statuses. |
| `fee_eur`, `market_value_eur` | Recorded fee and estimated market value in euros. Blank means unavailable. Market value is a separate field. |
| `age_at_transfer` | Age in whole years on the effective date, calculated from the player's birth date when available. |
| `position`, `sub_position` | Player profile positions from the snapshot. A player's position can change over their career. |

## Use the archive

Unpack for spreadsheet use with `gzip -dc data/transfer-archive.csv.gz > /tmp/football-transfers.csv`. DuckDB can query it directly. For example, this finds the highest recorded fees through the snapshot cutoff.

```sql
SELECT player_name, from_club_name, to_club_name, transfer_date, fee_eur
FROM read_csv_auto('data/transfer-archive.csv.gz')
WHERE fee_eur > 0 AND transfer_date <= DATE '2026-07-11'
ORDER BY fee_eur DESC, transfer_id
LIMIT 20;
```

## Limits of the archive

- It mostly covers players active since about 2012, so many older stars, such as Kaká, Robben and Gareth Bale, are missing.
- Fees often include bonuses. It lists Bellingham at €127m, where Wikipedia gives an initial €103m. Check every fee before using it in the game.
- Some records look wrong, such as a €2.5m fee for Arda Güler at age 13.
- The upstream project uses CC0, but its data was scraped from Transfermarkt. Check Transfermarkt's terms before publishing either CSV file.

## Source and rebuild

The data comes from dcaribou's Transfermarkt-derived snapshot under CC0 1.0. The archive keeps every transfer row, joins player profile fields, calculates age, renames fields and adds the stable key. [Source project](https://github.com/dcaribou/transfermarkt-datasets) · [License](https://github.com/dcaribou/transfermarkt-datasets/blob/master/LICENSE) · [Snapshot status](https://github.com/dcaribou/transfermarkt-datasets/discussions/383)

From the project root, run with Python 3.8 or later.

```sh
curl -fL https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/transfers.csv.gz -o /tmp/transfers.csv.gz
curl -fL https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/players.csv.gz -o /tmp/players.csv.gz
python3 scripts/build-transfer-archive.py /tmp/transfers.csv.gz /tmp/players.csv.gz
```

The source files were retrieved on 2026-12-26. Their SHA-256 checksums identify the exact inputs.

```text
90326983daf7e6ac7aabdfe62b90936d9bf1dd2171e53dec75c3751eb1620a83  transfers.csv.gz
d22e407981d5b51a79bf8ff59835729f3526f7dc3495a6d8ed2f852ed2e86403  players.csv.gz
```

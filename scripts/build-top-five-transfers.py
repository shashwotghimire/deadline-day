#!/usr/bin/env python3
"""Export club-to-club moves involving selected clubs from the local archive."""

import csv
import gzip
from pathlib import Path
from tempfile import TemporaryDirectory


DATA = Path(__file__).resolve().parents[1] / "data"
SNAPSHOT_CUTOFF = "2026-07-11"
NON_CLUB_IDS = {"75", "123", "515", "2113"}  # Unknown, Retired, Without Club, Career break
ADDED_FIELDS = (
    "featured_direction", "from_featured_club", "from_featured_league",
    "to_featured_club", "to_featured_league",
)


def main():
    with (DATA / "top-five-clubs.csv").open(encoding="utf-8", newline="") as roster:
        clubs = {club["club_id"]: club for club in csv.DictReader(roster)}

    with gzip.open(DATA / "transfer-archive.csv.gz", "rt", encoding="utf-8", newline="") as archive:
        reader = csv.DictReader(archive)
        fields = [*reader.fieldnames, *ADDED_FIELDS]
        transfers = []

        for row in reader:
            from_id, to_id = row["from_club_id"], row["to_club_id"]
            origin, destination = clubs.get(from_id), clubs.get(to_id)
            if not (origin or destination) or row["transfer_date"] > SNAPSHOT_CUTOFF:
                continue
            if from_id == to_id or from_id in NON_CLUB_IDS or to_id in NON_CLUB_IDS:
                continue

            if origin and destination:
                direction = "between_featured_clubs"
            elif destination:
                direction = "to_featured_club"
            else:
                direction = "from_featured_club"

            transfers.append({
                **row,
                "featured_direction": direction,
                "from_featured_club": origin["club_name"] if origin else "",
                "from_featured_league": origin["league"] if origin else "",
                "to_featured_club": destination["club_name"] if destination else "",
                "to_featured_league": destination["league"] if destination else "",
            })

    output_path = DATA / "top-five-transfers.csv"
    with TemporaryDirectory(dir=DATA) as temp_dir:
        temporary_path = Path(temp_dir) / output_path.name
        with temporary_path.open("w", encoding="utf-8", newline="") as output:
            writer = csv.DictWriter(output, fields, lineterminator="\n")
            writer.writeheader()
            writer.writerows(transfers)
        temporary_path.replace(output_path)

    print(f"Wrote {len(transfers):,} transfers for {len(clubs)} featured clubs")


if __name__ == "__main__":
    main()

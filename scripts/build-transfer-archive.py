#!/usr/bin/env python3
"""Join the upstream Transfermarkt CSV exports into a local transfer archive."""

import argparse
import csv
import gzip
import io
from datetime import date
from decimal import Decimal
from pathlib import Path
from tempfile import NamedTemporaryFile


FIELDS = (
    "transfer_id", "player_id", "player_name", "transfer_date", "season",
    "from_club_id", "from_club_name", "to_club_id", "to_club_name",
    "fee_eur", "market_value_eur", "age_at_transfer", "position",
    "sub_position", "player_profile_url",
)
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "data" / "transfer-archive.csv.gz"


def read_rows(path):
    open_csv = gzip.open if path.suffix == ".gz" else open
    with open_csv(path, "rt", encoding="utf-8-sig", newline="") as source:
        yield from csv.DictReader(source)


def age_at_transfer(birth_date, transfer_date):
    if not birth_date:
        return None
    born = date.fromisoformat(birth_date[:10])
    moved = date.fromisoformat(transfer_date)
    return moved.year - born.year - ((moved.month, moved.day) < (born.month, born.day))


def write_archive(transfers_path, players_path, destination):
    players = {}
    for player in read_rows(players_path):
        player_id = player["player_id"]
        if player_id in players:
            raise ValueError(f"Duplicate player ID: {player_id}")
        players[player_id] = player

    seen = set()
    counts = dict.fromkeys(("positive", "zero", "unknown"), 0)
    writer = csv.writer(destination, lineterminator="\n")
    writer.writerow(FIELDS)

    for transfer in read_rows(transfers_path):
        player_id = transfer["player_id"]
        moved = transfer["transfer_date"]
        from_id, to_id = transfer["from_club_id"], transfer["to_club_id"]
        transfer_id = f"tm-{player_id}-{moved}-{from_id}-{to_id}"
        if transfer_id in seen:
            raise ValueError(f"Duplicate transfer ID: {transfer_id}")
        seen.add(transfer_id)

        raw_fee = transfer["transfer_fee"]
        fee = Decimal(raw_fee) if raw_fee else None
        if fee is not None and (not fee.is_finite() or fee < 0):
            raise ValueError(f"Invalid transfer fee for {transfer_id}: {raw_fee}")
        counts["unknown" if fee is None else "zero" if fee == 0 else "positive"] += 1

        player = players.get(player_id, {})
        writer.writerow((
            transfer_id, player_id, transfer["player_name"], moved, transfer["transfer_season"],
            from_id, transfer["from_club_name"], to_id, transfer["to_club_name"],
            raw_fee, transfer["market_value_in_eur"], age_at_transfer(player.get("date_of_birth"), moved),
            player.get("position"), player.get("sub_position"), player.get("url"),
        ))

    if not seen:
        raise ValueError("The transfer export contains no records")
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("transfers", type=Path, help="Upstream transfers.csv or transfers.csv.gz")
    parser.add_argument("players", type=Path, help="Upstream players.csv or players.csv.gz")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Destination .csv.gz file")
    args = parser.parse_args()

    with NamedTemporaryFile(dir=args.output.parent, delete=False) as temporary:
        temporary_path = Path(temporary.name)
        try:
            with gzip.GzipFile(filename="", fileobj=temporary, mode="wb", mtime=0) as compressed:
                with io.TextIOWrapper(compressed, encoding="utf-8", newline="") as destination:
                    counts = write_archive(args.transfers, args.players, destination)
            temporary.close()
            temporary_path.replace(args.output)
        finally:
            temporary_path.unlink(missing_ok=True)

    print(f"Wrote {sum(counts.values()):,} transfers to {args.output}")
    print(", ".join(f"{count:,} {label} fees" for label, count in counts.items()))


if __name__ == "__main__":
    main()

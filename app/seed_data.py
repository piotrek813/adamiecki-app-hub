"""Demo master data used to seed an empty database."""
from datetime import date, datetime, timedelta

FAMILIES = [
    {"id": "fam_hydro", "name": "Hydraulic Pumps", "color": "#ed071b"},
    {"id": "fam_valve", "name": "Valves", "color": "#1c4a61"},
    {"id": "fam_heat", "name": "Heat Exchangers", "color": "#664400"},
    {"id": "fam_motor", "name": "Electric Motors", "color": "#084f06"},
]

PRODUCTS = [
    {"code": "HYD-101", "name": "Hydraulic pump 12 cc", "familyId": "fam_hydro", "outputPerHour": 48},
    {"code": "HYD-204", "name": "Hydraulic pump 25 cc", "familyId": "fam_hydro", "outputPerHour": 36},
    {"code": "HYD-330", "name": "Hydraulic pump 45 cc", "familyId": "fam_hydro", "outputPerHour": 24},
    {"code": "VAL-110", "name": "Solenoid valve 2/2", "familyId": "fam_valve", "outputPerHour": 120},
    {"code": "VAL-220", "name": "Proportional valve", "familyId": "fam_valve", "outputPerHour": 60},
    {"code": "VAL-305", "name": "Check valve DN20", "familyId": "fam_valve", "outputPerHour": 150},
    {"code": "HEX-410", "name": "Plate heat exchanger M6", "familyId": "fam_heat", "outputPerHour": 18},
    {"code": "HEX-520", "name": "Plate heat exchanger M10", "familyId": "fam_heat", "outputPerHour": 12},
    {"code": "MOT-610", "name": "Motor 2.2 kW", "familyId": "fam_motor", "outputPerHour": 30},
    {"code": "MOT-720", "name": "Motor 5.5 kW", "familyId": "fam_motor", "outputPerHour": 20},
]

MATRIX = {
    "fam_hydro": {"fam_hydro": 0, "fam_valve": 45, "fam_heat": 75, "fam_motor": 60},
    "fam_valve": {"fam_hydro": 50, "fam_valve": 0, "fam_heat": 65, "fam_motor": 55},
    "fam_heat": {"fam_hydro": 80, "fam_valve": 70, "fam_heat": 0, "fam_motor": 90},
    "fam_motor": {"fam_hydro": 55, "fam_valve": 50, "fam_heat": 85, "fam_motor": 0},
}

LINES = [
    {
        "id": "line_a",
        "name": "Assembly Line A",
        "code": "L-01",
        "baseWorkers": 8,
        "shifts": [
            {"id": "sh_a1", "name": "Day", "start": "06:00", "end": "14:00", "workers": 8},
            {"id": "sh_a2", "name": "Evening", "start": "14:00", "end": "22:00", "workers": 7},
            {"id": "sh_a3", "name": "Night", "start": "22:00", "end": "06:00", "workers": 5},
        ],
        "breaks": [
            {"id": "br_a1", "name": "Lunch", "start": "10:00", "duration": 30},
            {"id": "br_a2", "name": "Dinner", "start": "18:00", "duration": 30},
            {"id": "br_a3", "name": "Night break", "start": "02:00", "duration": 20},
        ],
    },
    {
        "id": "line_b",
        "name": "Valve Line B",
        "code": "L-02",
        "baseWorkers": 6,
        "shifts": [
            {"id": "sh_b1", "name": "Day", "start": "06:00", "end": "14:00", "workers": 6},
            {"id": "sh_b2", "name": "Evening", "start": "14:00", "end": "22:00", "workers": 6},
        ],
        "breaks": [
            {"id": "br_b1", "name": "Lunch", "start": "11:00", "duration": 30},
            {"id": "br_b2", "name": "Dinner", "start": "19:00", "duration": 30},
        ],
    },
    {
        "id": "line_c",
        "name": "Heat Exchanger Line C",
        "code": "L-03",
        "baseWorkers": 5,
        "shifts": [
            {"id": "sh_c1", "name": "Day", "start": "07:00", "end": "15:00", "workers": 5},
            {"id": "sh_c2", "name": "Evening", "start": "15:00", "end": "23:00", "workers": 4},
        ],
        "breaks": [
            {"id": "br_c1", "name": "Lunch", "start": "11:30", "duration": 30},
            {"id": "br_c2", "name": "Dinner", "start": "19:30", "duration": 30},
        ],
    },
]

USERS = [
    {"id": "u_piotr", "name": "Piotr Smolinski", "email": "piotr.smolinski@danfoss.com", "role": "admin",
     "initials": "PS", "title": "Production Engineering", "line": None},
]

PLANS = {
    "line_a": [
        {"code": "HYD-101", "qty": 380, "start": "06:00"},
        {"code": "HYD-204", "qty": 260, "start": "14:00"},
        {"code": "VAL-110", "qty": 900, "start": "22:00"},
    ],
    "line_b": [
        {"code": "VAL-110", "qty": 950, "start": "06:00"},
        {"code": "VAL-220", "qty": 420, "start": "14:00"},
    ],
    "line_c": [
        {"code": "HEX-410", "qty": 130, "start": "07:00"},
        {"code": "HEX-520", "qty": 90, "start": "15:00"},
    ],
}


def _at(day: date, hm: str) -> int:
    hour, minute = (int(x) for x in hm.split(":"))
    return int(datetime(day.year, day.month, day.day, hour, minute).timestamp() * 1000)


def demo_schedules(day: date) -> dict:
    products = {p["code"]: p for p in PRODUCTS}
    schedules = {}
    for line_id, jobs in PLANS.items():
        cursor = _at(day, jobs[0]["start"])
        items = []
        for idx, job in enumerate(jobs):
            product = products[job["code"]]
            duration_min = round(job["qty"] / product["outputPerHour"] * 60)
            start = cursor
            end = start + duration_min * 60000
            cursor = end + 30 * 60000
            items.append(
                {
                    "id": f"job_{line_id}_{idx}",
                    "productCode": job["code"],
                    "familyId": product["familyId"],
                    "quantity": job["qty"],
                    "start": start,
                    "end": end,
                    "status": "done" if idx == 0 else ("running" if idx == 1 else "planned"),
                    "produced": job["qty"] if idx == 0 else (round(job["qty"] * 0.42) if idx == 1 else 0),
                    "changeoverFrom": jobs[idx - 1]["code"] if idx else None,
                    "changeoverMin": 0 if idx == 0 else 30,
                }
            )
        schedules[line_id] = {"dateKey": day.isoformat(), "items": items}
    return schedules


def demo_failures(day: date) -> list:
    return [
        {
            "id": "fail_demo_1",
            "lineId": "line_a",
            "jobId": None,
            "start": _at(day, "08:12"),
            "durationMin": 25,
            "reason": "Tool wear",
            "note": "Insert replaced on station 3",
            "reportedBy": "Ali Yilmaz",
        },
        {
            "id": "fail_demo_2",
            "lineId": "line_b",
            "jobId": None,
            "start": _at(day, "09:40"),
            "durationMin": 12,
            "reason": "Material shortage",
            "note": "Waiting for valve bodies from warehouse",
            "reportedBy": "Ali Yilmaz",
        },
    ]


def tomorrow(day: date) -> date:
    return day + timedelta(days=1)

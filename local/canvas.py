"""Read Canvas course metadata or a single supported file. No persistent cache."""
import hashlib
import json
import os
import re
import sys
from pathlib import Path

import requests

ROOT = Path(os.getenv("COURSE_BUDDY_ROOT", Path.home() / "Documents/期末复习/course-buddy-v2"))
sys.path.insert(0, str(ROOT))
from course_buddy_v2.canvas_api import CANVAS_BASE, load_canvas_token

MAX = 25 * 1024 * 1024
FORMATS = {"pdf", "txt", "md", "pptx", "docx"}


def get(path, **params):
    token = load_canvas_token()
    if not token:
        raise PermissionError
    r = requests.get(CANVAS_BASE + "/api/v1/" + path, params=params, timeout=15,
                     headers={"Authorization": "Bearer " + token}, allow_redirects=False)
    if r.status_code in (401, 403):
        raise PermissionError
    if r.status_code != 200:
        raise ValueError
    return r


def pages(path, **params):
    for page in range(1, 101):
        r = get(path, page=page, per_page=100, **params)
        yield from r.json()
        if "next" not in r.links:
            return
    raise ValueError


def metadata(file):
    label = file.get("display_name") or file["filename"]
    fmt = Path(file.get("filename") or label).suffix.lower()[1:]
    return dict(id=str(file["id"]), label=label, format=fmt,
                size=file.get("size") or 0, updatedAt=file.get("updated_at"),
                locked=bool(file.get("locked_for_user") or file.get("hidden_for_user")))


def archived_pdf(course, meta):
    # Use only the reviewed PDF for this exact Canvas version.
    if course != "95078":
        return None
    repo = Path(__file__).resolve().parents[1]
    objects = repo / "cloudflare/.private/objects"
    index = repo.parent / "朝花夕拾-早期原型/.local/course.json"
    key = "canvas-file-" + meta["id"]
    try:
        resource = next(r for r in json.loads(index.read_text())["resources"] if r["id"] == key)
        manifest = json.loads((objects / "_library.json").read_text())
        entry = manifest["courses"]["se"]["files"][key]
        if not meta["updatedAt"] or resource["updatedAt"] != meta["updatedAt"]:
            return None
        if resource["size"] != meta["size"] or entry["original"] != resource["sourceHash"]:
            return None
        digest = entry["preview"]
        if not re.fullmatch("[a-f0-9]{64}", digest):
            return None
        data = (objects / digest).read_bytes()
        if data.startswith(b"%PDF-") and hashlib.sha256(data).hexdigest() == digest:
            return bytearray(data)
    except (OSError, KeyError, StopIteration, ValueError):
        pass
    return None


def run(args):
    if not all(re.fullmatch(r"\d{1,12}", s) for s in args) or len(args) > 2:
        raise ValueError
    courses = {str(c["id"]): c["name"] for c in pages(
        "courses", enrollment_type="student", enrollment_state="active") if c.get("name")}
    if not args:
        return [{"id": k, "title": v} for k, v in courses.items()]
    course = args[0]
    if course not in courses:
        raise PermissionError
    path = "courses/" + course + "/files"
    if len(args) == 1:
        return [metadata(f) for f in pages(path)]
    f = get(path + "/" + args[1]).json()
    meta = metadata(f)
    if meta["locked"] or meta["id"] != args[1]:
        raise PermissionError
    fmt = meta["format"]
    if fmt in ("pptx", "docx"):
        return archived_pdf(course, meta) or {"needsPdf": True}
    if fmt not in FORMATS or meta["size"] > MAX or not f["url"].startswith(CANVAS_BASE + "/"):
        raise ValueError
    # Canvas issues a signed URL. No Canvas API credentials follow the download.
    with requests.get(f["url"], stream=True, timeout=20) as r:
        r.raise_for_status()
        body = bytearray()
        for chunk in r.iter_content(65536):
            body.extend(chunk)
            if len(body) > MAX:
                raise ValueError
        if (meta["size"] and len(body) != meta["size"]) or "text/html" in r.headers.get("Content-Type", ""):
            raise ValueError
        if fmt == "pdf":
            if not body.startswith(b"%PDF-"):
                raise ValueError
            return body
        return {"content": body.decode("utf-8-sig")}


if __name__ == "__main__":
    try:
        result = run(sys.argv[1:])
        sys.stdout.buffer.write(result if isinstance(result, bytearray) else json.dumps(result, ensure_ascii=False).encode())
    except PermissionError:
        sys.exit(3)
    except Exception:
        sys.exit(4)

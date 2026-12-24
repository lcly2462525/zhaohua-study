"""Prepare the local, reviewed archive for authenticated storage, without Canvas requests."""
import argparse
import hashlib
import json
import mimetypes
import subprocess
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "朝花夕拾-书架与离线构建"
LEGACY = ROOT.parent / "朝花夕拾-早期原型" / ".local"
TOPICS = ROOT.parent.parent / "课堂笔记" / "主题精读" / "本机书架.json"
RAW = Path.home() / "Documents/期末复习/course-buddy-v2/data/downloads/93571/transcripts"
PRIVATE = ROOT / "cloudflare/.private"

def read(path):
    return json.loads(path.read_text())

def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".pending")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")
    temp.replace(path)

def render(text):
    return subprocess.run(["rtk", "proxy", "pandoc", "--from=markdown", "--to=html5", "--mathml", "--wrap=none"],
                          input=text, text=True, capture_output=True, check=True).stdout

def needs_original(resource, light, root):
    # Keep the only usable copy. Text alone cannot preserve diagrams.
    if not light or not resource.get("preview") or not resource.get("detail"):
        return True
    if Path(resource.get("archive", "")).suffix.lower() != ".pptx":
        return True
    preview = (root / resource["preview"]).resolve()
    if not preview.is_relative_to(root.resolve()) or preview.suffix.lower() != ".pdf":
        return True
    with preview.open("rb") as stream:
        if stream.read(5) != b"%PDF-":
            raise ValueError("PDF 预览格式错误，请重新生成")
        stream.seek(max(0, preview.stat().st_size - 1024))
        if b"%%EOF" not in stream.read():
            raise ValueError("PDF 预览不完整，请重新生成")
    return False

def prepare(light=False):
    target = PRIVATE / "light" if light else PRIVATE
    directory = target / "objects"
    directory.mkdir(parents=True, exist_ok=True)
    objects = {}
    def store(data, mime, name):
        assert len(data) < 25 * 1024 * 1024, "文件超过当前存储单件限制"
        digest = hashlib.sha256(data).hexdigest()
        path = directory / digest
        if path.exists():
            assert path.read_bytes() == data
        else:
            path.write_bytes(data)
        objects[digest] = dict(bytes=len(data), mime=mime, name=name)
        return digest
    def file(path):
        return store(path.read_bytes(), mimetypes.guess_type(path.name)[0] or "application/octet-stream", path.name)
    def document(value, name):
        return store(json.dumps(value, ensure_ascii=False).encode(), "application/json; charset=utf-8", name)

    raw = {}
    for path in RAW.glob("*.json"):
        value = read(path)
        records = value.get("data", {}).get("originalList", [])
        if value.get("dataOk") and records:
            ids = {str(r["courseId"]) for r in records}
            assert len(ids) == 1
            raw[ids.pop()] = records

    finance_books = read(SOURCE / "src/data/finance-catalog.json")
    finance_files = {}
    for key, metadata in read(SOURCE / "src/data/finance-files.json").items():
        meta = dict(metadata)
        path = SOURCE / "public/finance-public" / meta["object"]
        data = path.read_bytes()
        assert hashlib.sha256(data).hexdigest() == path.stem
        if key.startswith("t-") and key[2:] in raw:
            rows = raw[key[2:]]
            data = ("\n".join(f'{row["bg"]//60000:02d}:{row["bg"]//1000%60:02d} {row.get("res") or ""}' for row in rows) + "\n").encode()
            meta.update(kind="text", name=meta["name"].replace("教学摘录", "逐句课堂文字"), segments=len(rows))
        meta["object"] = store(data, mimetypes.guess_type(path.name)[0] or "application/octet-stream", meta["name"])
        finance_files[key] = meta

    books = {b["id"]: b for b in read(SOURCE / "src/data/catalog.json")}
    se_files = {}
    for resource in read(LEGACY / "course.json")["resources"]:
        key = resource["id"]
        if key not in books:
            books[key] = dict(id=key, label=resource["title"], category=resource["category"], date=resource.get("date"), sourceUrl=resource.get("sourceUrl"))
        meta = dict(kind="resource", name=resource.get("filename") or resource["title"])
        for field, destination in (("archive", "original"), ("preview", "preview")):
            if field == "archive" and not needs_original(resource, light, LEGACY):
                continue
            if resource.get(field):
                path = (LEGACY / resource[field]).resolve()
                assert path.is_relative_to(LEGACY.resolve())
                meta[destination] = file(path)
        if resource.get("detail"):
            path = (LEGACY / resource["detail"]).resolve()
            assert path.is_relative_to(LEGACY.resolve())
            detail = read(path)
            text = detail.get("text") or ""
            if text:
                detail["html"] = render(text)
            elif detail.get("assignment", {}).get("description"):
                detail["html"] = detail["assignment"]["description"]
            meta["object"] = document(detail, key + ".json")
            se_files[key] = meta
        if key in se_files:
            books[key]["privateArchive"] = True

    for note in read(TOPICS):
        key = note["id"]
        meta = dict(kind="document", name=note["label"] + ".md",
                    object=document(dict(html=note["html"], markdown=note["markdown"]), key + ".json"))
        se_files[key] = meta
        public = {k:v for k,v in note.items() if k not in {"html", "markdown"}}
        public.update(privateArchive=True, topicEdition=True)
        books[key] = {**books.get(key, {}), **public}

    manifest = dict(format="night.library.v1", version=datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(timespec="seconds"),
                    courses=dict(finance=dict(books=finance_books, files=finance_files),
                                 se=dict(books=list(books.values()), files=se_files)), objects=objects)
    write(target / "library.json", manifest)
    write(directory / "_library.json", manifest)
    if not light:
        write(ROOT / "src/data/online-software-books.json", list(books.values()))
    print(json.dumps(dict(courses={k:len(v["books"]) for k,v in manifest["courses"].items()},
                          objects=len(objects), bytes=sum(o["bytes"] for o in objects.values()),
                          largest=max(o["bytes"] for o in objects.values())), ensure_ascii=False))
    return manifest

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--light", action="store_true", help="Stage a private copy without redundant PPTX files")
    prepare(light=parser.parse_args().light)

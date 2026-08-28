from pathlib import Path
p = Path(r"C:\GitHub\04-02. eruso_eternal_memory\frontend\src\pages\ConsultationAdminPage.jsx")
t = p.read_text(encoding="utf-8")
old = "    <div style={{\n      padding: '24px 32px',"
new = "    <div className=\"admin-consult-page\" style={{\n      padding: '24px 32px',"
if old not in t:
    raise SystemExit("pattern not found")
if 'className="admin-consult-page"' in t:
    print("already")
else:
    p.write_text(t.replace(old, new, 1), encoding="utf-8")
    print("updated")

<<<<<<< HEAD
from pathlib import Path
=======
﻿from pathlib import Path
>>>>>>> dbdbc7421db3b7ad72a85662e9919b1d05bc8d57

path = Path("app/services/avatar_pricing.py")
lines = path.read_text(encoding="utf-8").splitlines()

fixed = []
for line in lines:
    if '"summary":' in line:
        indent = line[:len(line) - len(line.lstrip())]
        fixed.append(
            indent
            + '"summary": "\\uc0c1\\uc6a9 API\\ub294 \\ud56d\\uc0c1 \\uc720\\ub8cc, '
            + '\\uc624\\ud508\\uc18c\\uc2a4 \\ub85c\\uceec \\ubaa8\\ub4c8\\uc740 '
            + '5\\ucd08 \\ubbf8\\ub9cc \\ubb34\\ub8cc \\uccb4\\ud5d8 \\ud6c4 API '
            + '\\uae30\\uc900 \\ub2e8\\uac00\\ub85c \\uacfc\\uae08\\ud55c\\ub2e4.",'
        )
    else:
        fixed.append(line)

path.write_text("\n".join(fixed) + "\n", encoding="utf-8")
print("summary line replaced")

import sys
sys.path.insert(0, '/app')
import app.main as m
from fastapi.routing import APIRoute
routes = [r.path for r in m.app.routes if isinstance(r, APIRoute)]
debug_routes = [r for r in routes if 'debug' in r]
print('debug:', debug_routes)
print('total APIRoute:', len(routes))
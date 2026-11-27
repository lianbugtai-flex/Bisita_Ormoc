# Local Ormoc walking router

This local router reads an OpenStreetMap road graph and serves an OSRM-compatible
`/route/v1/walking/...` endpoint. It binds to `127.0.0.1:5002` and does not send
route coordinates to a public routing service. The Bisita Ormoc API remains on port 5001.

## One-time setup

From this directory, using Python 3.12 or newer:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe build_graph.py
```

The graph builder downloads the Philippines OpenStreetMap extract from Geofabrik, then
keeps only walkable road segments inside the Ormoc boundary. The original PBF is removed
after a successful build to save disk space; the compressed local graph remains in
`data/ormoc-roads.json.gz`.

## Start the router

```powershell
.\.venv\Scripts\python.exe server.py
```

Check `http://localhost:5002/health`. Keep this process running while using the map. The
Vite development server proxies the frontend's `/routing` calls to this local service.

Road data © OpenStreetMap contributors, available under the Open Database License (ODbL).

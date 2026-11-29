# Local Philippines walking and driving router

The local router serves OSRM-compatible walking and driving routes for points
within the Philippines map coverage. It binds to `127.0.0.1:5002` and does not
send route coordinates to a public routing service. The Bisita Ormoc API remains
on port 5001.

## One-time setup

From this directory, using Python 3.12 or newer:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe build_graph.py
```

The graph builder downloads the Philippines OpenStreetMap extract from Geofabrik
(about 615 MB) and builds local walkable and drivable roads, including one-way
driving restrictions and mapped ferry ways. The original PBF is removed after a
successful build to save disk space; the indexed local graph remains in
`data/philippines-roads.sqlite3`. Both files are generated locally and ignored
by Git.

## Start the router

```powershell
.\.venv\Scripts\python.exe server.py
```

Check `http://localhost:5002/health`. Keep this process running while using the
map. The Vite development server proxies the frontend's `/routing` calls to this
local service. The map can pan across the Philippines, choose destinations by
clicking the map, and request walking or driving routes with up to three
alternatives. Routes between disconnected islands may be unavailable when the
local road/ferry data does not provide a connected path.

Road data © OpenStreetMap contributors, available under the Open Database
License (ODbL).

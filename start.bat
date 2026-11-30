@echo off
setlocal
rem ------------------------------------------------------------------
rem  LIMBER launcher. Double-click, or run from a terminal:
rem    start.bat          Docker mode (Postgres + backend + frontend)
rem    start.bat local    No Docker: SQLite backend + Vite frontend
rem    start.bat stop     Stop the Docker containers
rem ------------------------------------------------------------------
cd /d "%~dp0"

if not exist ".env" (
    echo [LIMBER] No .env file found. Copy .env.example to .env and set JWT_SECRET first.
    pause
    exit /b 1
)

if /i "%~1"=="local" goto local
if /i "%~1"=="stop"  goto stop

rem ===================== Docker mode =====================
where docker >nul 2>&1 || (
    echo [LIMBER] Docker is not installed. Use "start.bat local" instead.
    pause
    exit /b 1
)

docker info >nul 2>&1
if not errorlevel 1 goto dockerready
echo [LIMBER] Docker is not running. Starting Docker Desktop...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
echo [LIMBER] Waiting for Docker to be ready...
:waitdocker
timeout /t 3 /nobreak >nul
docker info >nul 2>&1 || goto waitdocker
:dockerready

rem If another project already uses Postgres' port 5432, expose LIMBER's db on 5433.
rem (The backend talks to the db inside Docker, so this only affects outside tools.)
netstat -ano | findstr /r /c:":5432 .*LISTENING" >nul || goto portok
set "HOLDER=none"
for /f %%i in ('docker ps -q --filter "publish=5432"') do set "HOLDER=%%i"
docker compose ps -q db 2>nul | findstr /b "%HOLDER%" >nul && goto portok
echo [LIMBER] Port 5432 is used by another program; exposing LIMBER's database on 5433.
set "DB_PORT=5433"
:portok

echo [LIMBER] Building and starting containers...
docker compose up --build -d || (
    echo [LIMBER] docker compose failed.
    pause
    exit /b 1
)

echo [LIMBER] Waiting for the backend at http://localhost:8000 ...
:waitbackend
timeout /t 2 /nobreak >nul
curl -s -o nul http://localhost:8000/docs || goto waitbackend

echo [LIMBER] Loading the exercise catalog (safe to repeat)...
docker compose exec -T backend python -m scripts.import_catalog --load-only

echo.
echo [LIMBER] Ready.  App: http://localhost:5173   API docs: http://localhost:8000/docs
echo [LIMBER] Showing logs. Close this window or press Ctrl+C to stop watching;
echo [LIMBER] the app keeps running until you run "start.bat stop".
start "" http://localhost:5173
docker compose logs -f backend frontend
exit /b 0

:stop
docker compose down
exit /b 0

rem ===================== Local mode (no Docker) =====================
:local
if not exist "backend\.venv\Scripts\python.exe" (
    echo [LIMBER] Creating backend virtual environment...
    python -m venv backend\.venv || (echo [LIMBER] Python 3.12+ is required. & pause & exit /b 1)
    backend\.venv\Scripts\python -m pip install -r backend\requirements-dev.txt || (pause & exit /b 1)
)
if not exist "frontend\node_modules" (
    echo [LIMBER] Installing frontend packages...
    pushd frontend
    call npm install || (popd & pause & exit /b 1)
    popd
)

rem The .env points at the Docker Postgres; use the local SQLite file instead.
set "DATABASE_URL=sqlite:///./dev.db"

echo [LIMBER] Preparing the database...
pushd backend
.venv\Scripts\python -m alembic upgrade head || (popd & pause & exit /b 1)
.venv\Scripts\python -m scripts.import_catalog --load-only
popd

echo [LIMBER] Starting backend and frontend in their own windows...
start "LIMBER backend" cmd /k "cd /d "%~dp0backend" && set DATABASE_URL=sqlite:///./dev.db&& .venv\Scripts\python -m uvicorn app.main:app --reload"
start "LIMBER frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo [LIMBER] Waiting for the frontend...
:waitfrontend
timeout /t 2 /nobreak >nul
curl -s -o nul http://localhost:5173 || goto waitfrontend

start "" http://localhost:5173
echo [LIMBER] Ready.  App: http://localhost:5173   API docs: http://localhost:8000/docs
echo [LIMBER] Close the two LIMBER windows to stop the app.
exit /b 0

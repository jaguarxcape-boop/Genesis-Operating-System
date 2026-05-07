"""
Finalized Native libSQL Backend for Django
Architected for stability on Render/Turso using the Rust-backed 'libsql' SDK.
"""
import libsql
import sys
from django.db.backends.sqlite3.base import DatabaseWrapper as SQLiteDatabaseWrapper

class DatabaseWrapper(SQLiteDatabaseWrapper):
    """
    A robust, native-first wrapper for libSQL/Turso.
    Overrides brittle SQLite-specific assumptions in Django's core.
    """
    
    def get_new_connection(self, conn_params):
        database_url = conn_params.get('database', '')
        auth_token = conn_params.get('auth_token', '')
        
        # 1. Clean and normalize the connection URL
        # The native driver is strict about schemes and trailing slashes.
        if not database_url.startswith(("libsql://", "wss://", "https://", "ws://")):
             database_url = f"libsql://{database_url}"
        database_url = database_url.rstrip('/')

        # 2. Establish the native connection (Rust-backed)
        try:
            return libsql.connect(database_url, auth_token=auth_token)
        except Exception as e:
            print(f"\n[LIB_SQL NATIVE] Connection failed for {database_url}")
            print(f"[LIB_SQL NATIVE] Error: {str(e)}\n")
            raise

    def init_connection_state(self):
        # We do NOT call super().init_connection_state() because it tries to 
        # execute pragmas (like 'journal_mode') that fail on remote Turso databases.
        # Remote Turso is already optimized for concurrent access.
        pass

    def _set_autocommit(self, autocommit):
        # The native libSQL Connection object is immutable regarding 'isolation_level'.
        # We bypass Django's attempt to write to it directly.
        # The driver handles transaction boundaries internally via Hrana 3.
        pass

    def create_cursor(self, name=None):
        """
        Overrides Django's cursor creation to remove keyword arguments (factory)
        that are unsupported by the native libSQL driver.
        """
        cursor = self.connection.cursor()
        return LibSQLCursorWrapper(cursor)

class LibSQLCursorWrapper:
    """
    Diagnostic and compatibility wrapper for libSQL cursors.
    Maps native cursor behavior to what Django expects.
    """
    def __init__(self, cursor):
        self.cursor = cursor

    def execute(self, sql, params=None):
        # Native libSQL SDK prefers lists/dicts for params. 
        if params is not None and not isinstance(params, (list, dict)):
            params = list(params)

        # DEBUG: Log every query to catch the exact moment of failure
        # We use stderr to bypass some buffering and flush immediately.
        sys.stderr.write(f"\n[LIB_SQL EXEC] {sql}\n")
        if params:
            sys.stderr.write(f"[LIB_SQL PARAMS] {params}\n")
        sys.stderr.flush()

        try:
            return self.cursor.execute(sql, params)
        except Exception as e:
            # Detailed diagnostic logging for any SQL failures
            sys.stderr.write(f"\n[LIB_SQL SQL_ERROR] Query: {sql}\n")
            if params:
                sys.stderr.write(f"[LIB_SQL SQL_ERROR] Params: {params}\n")
            sys.stderr.write(f"[LIB_SQL SQL_ERROR] Message: {str(e)}\n\n")
            sys.stderr.flush()
            raise

    def executemany(self, sql, param_list):
        # Normalize all params in the batch if they are tuples
        if param_list:
            try:
                param_list = [list(p) if isinstance(p, tuple) else p for p in param_list]
            except Exception:
                pass

        sys.stderr.write(f"\n[LIB_SQL BATCH] {sql}\n")
        sys.stderr.flush()

        try:
            return self.cursor.executemany(sql, param_list)
        except Exception as e:
            sys.stderr.write(f"\n[LIB_SQL SQL_ERROR] Batch Query: {sql}\n")
            sys.stderr.write(f"[LIB_SQL SQL_ERROR] Message: {str(e)}\n\n")
            sys.stderr.flush()
            raise

    def __getattr__(self, name):
        # Proxy all other attributes (fetchon, fetchall, etc.) to the real cursor
        return getattr(self.cursor, name)

    def __iter__(self):
        return iter(self.cursor)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.cursor.close()

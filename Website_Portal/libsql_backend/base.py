"""
Native libSQL Backend for Django (Turso Optimized)
This backend uses the high-performance 'libsql' native driver.
"""
import os
import libsql
from django.db.backends.sqlite3.base import DatabaseWrapper as SQLiteDatabaseWrapper

class DatabaseWrapper(SQLiteDatabaseWrapper):
    """
    Extends the standard SQLite backend to use the native libSQL driver 
    for remote Turso connections.
    """
    
    def get_new_connection(self, conn_params):
        # 1. Extract the base URL from the 'NAME' setting
        database_url = conn_params.get('database', '')
        
        # 2. Extract auth token (prioritize explicitly passed token in OPTIONS)
        # Fallback to parsing from URL if needed
        auth_token = conn_params.get('auth_token')
        
        if not auth_token and '?authToken=' in database_url:
            # Clean up the URL if the token was embedded
            parts = database_url.split('?authToken=')
            database_url = parts[0]
            auth_token = parts[1]

        # 3. Establish the native connection
        # This handles libsql://, wss://, and https:// automatically and robustly.
        try:
            return libsql.connect(
                database_url, 
                auth_token=auth_token,
                # Enable consistent transaction behavior for Django
                # libsql-python handles this internally in its DBAPI2 wrapper
            )
        except Exception as e:
            # Enhanced error reporting for Render logs
            print(f"\n[NATIVE LIB_SQL] CONNECTION FAILED")
            print(f"[NATIVE LIB_SQL] URL: {database_url}")
            print(f"[NATIVE LIB_SQL] ERROR: {str(e)}\n")
            raise

    def init_connection_state(self):
        # Initialize connection state without triggering standard SQLite pragmas 
        # that might conflict with remote Turso state.
        pass

    def _set_autocommit(self, autocommit):
        """
        Overridden to prevent AttributeError on native libsql connection objects.
        The native driver handles isolation levels internally.
        """
        if self.connection is not None:
            try:
                # We try to set it, but catch the AttributeError if it's read-only
                # which is common in the native Rust-backed driver.
                self.connection.isolation_level = None if autocommit else "DEFERRED"
            except AttributeError:
                # Fallback: if we can't set isolation_level, we trust the 
                # native driver's default transaction behavior.
                pass

    def create_cursor(self, name=None):
        """
        Overridden to remove unsupported keyword arguments and add 
        diagnostic error reporting.
        """
        cursor = self.connection.cursor()
        return LibSQLCursorWrapper(cursor)

class LibSQLCursorWrapper:
    """
    Diagnostic wrapper to reveal the real errors hidden by TransactionManagementError.
    """
    def __init__(self, cursor):
        self.cursor = cursor

    def execute(self, sql, params=None):
        try:
            return self.cursor.execute(sql, params)
        except Exception as e:
            print(f"\n[LIB_SQL ERROR] SQL: {sql}")
            print(f"[LIB_SQL ERROR] PARAMS: {params}")
            print(f"[LIB_SQL ERROR] MESSAGE: {str(e)}\n")
            raise

    def executemany(self, sql, param_list):
        try:
            return self.cursor.executemany(sql, param_list)
        except Exception as e:
            print(f"\n[LIB_SQL ERROR] SQL: {sql}")
            print(f"[LIB_SQL ERROR] MESSAGE: {str(e)}\n")
            raise

    def __getattr__(self, name):
        return getattr(self.cursor, name)

    def __iter__(self):
        return iter(self.cursor)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.cursor.close()




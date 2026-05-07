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
        # We skip some standard SQLite pragmas that might not be 
        # supported or necessary for remote Turso connections.
        super().init_connection_state()
        
        # Ensure we are in a predictable state for Django's ORM
        with self.connection.cursor() as cursor:
            cursor.execute("PRAGMA foreign_keys = ON;")

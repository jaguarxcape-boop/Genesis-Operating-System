import libsql_client
from django.db.backends.sqlite3.base import DatabaseWrapper as SQLite3Wrapper
import logging

logger = logging.getLogger('django.db.backends')

class TursoDatabaseWrapper(SQLite3Wrapper):
    """
    A Django database backend for Turso.
    Extends the standard SQLite3 backend but overrides the connection
    to use the libsql-client for remote Turso access.
    """
    
    def get_new_connection(self, conn_params):
        # Extract Turso config from settings
        turso_url = self.settings_dict.get('TURSO_URL')
        turso_token = self.settings_dict.get('TURSO_TOKEN')
        
        if turso_url and turso_token:
            logger.info(f"Connecting to Turso at {turso_url}")
            # Use libsql-client to create a remote connection
            # We wrap it to provide a DBAPI2 compatible interface if needed,
            # but libsql-client's sync client is already very close.
            return libsql_client.create_client_sync(
                url=turso_url,
                auth_token=turso_token
            )
        
        return super().get_new_connection(conn_params)

    def create_cursor(self, name=None):
        if hasattr(self.connection, 'execute'):
            return TursoCursor(self.connection)
        return super().create_cursor(name)

class TursoCursor:
    """
    A simple cursor wrapper for the libsql sync client.
    """
    def __init__(self, client):
        self.client = client
        self.last_result = None
        self.rowcount = -1

    def execute(self, sql, params=None):
        # Convert Django's %s or ? placeholders if necessary
        # SQLite uses ?, and libsql-client handles this well.
        res = self.client.execute(sql, params or [])
        self.last_result = res
        self.rowcount = len(res.rows) if hasattr(res, 'rows') else -1
        return res

    def fetchone(self):
        if self.last_result and self.last_result.rows:
            row = self.last_result.rows.pop(0)
            return tuple(row)
        return None

    def fetchall(self):
        if self.last_result:
            return [tuple(r) for r in self.last_result.rows]
        return []

    def close(self):
        pass

    def __iter__(self):
        return iter(self.fetchall())

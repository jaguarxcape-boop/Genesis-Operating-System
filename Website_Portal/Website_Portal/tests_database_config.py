import os
from unittest.mock import patch

from django.test import SimpleTestCase

from Website_Portal.settings import _database_config_from_url, _should_require_db_ssl


class DatabaseSSLConfigTests(SimpleTestCase):
    def test_external_postgres_defaults_to_ssl_require(self):
        with patch.dict(os.environ, {}, clear=True):
            cfg = _database_config_from_url(
                "postgresql://user:pass@ep-cool-host.us-east-2.aws.neon.tech:5432/neondb",
                conn_max_age=600,
                ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
            )
        self.assertEqual(cfg.get("OPTIONS"), {"sslmode": "require"})
        self.assertEqual(cfg["CONN_MAX_AGE"], 600)
        self.assertTrue(cfg["CONN_HEALTH_CHECKS"])

    def test_explicit_sslmode_in_url_is_preserved_for_disable_and_verify_full(self):
        with patch.dict(os.environ, {"LEARN_DATABASE_SSL_REQUIRE": "true"}, clear=True):
            disabled = _database_config_from_url(
                "postgresql://user:pass@db-nhtbf2qv4f.db.internal:5432/learndb?sslmode=disable",
                ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
            )
            strict = _database_config_from_url(
                "postgresql://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=verify-full",
                ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
            )
        self.assertEqual(disabled.get("OPTIONS"), {"sslmode": "disable"})
        self.assertEqual(strict.get("OPTIONS"), {"sslmode": "verify-full"})

    def test_internal_staging_host_does_not_force_ssl_require(self):
        with patch.dict(os.environ, {}, clear=True):
            for url in (
                "postgresql://user:pass@db-nhtbf2qv4f.db.internal:5432/learndb",
                "postgresql://user:pass@10.0.11.2:5432/learndb",
                "postgresql://user:pass@localhost:5432/learndb",
                "postgresql://user:pass@[::1]:5432/learndb",
                "postgresql://user:pass@postgres.default.svc.cluster.local:5432/learndb",
            ):
                cfg = _database_config_from_url(
                    url,
                    ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
                )
                self.assertNotIn("sslmode", cfg.get("OPTIONS", {}), msg=url)

    def test_per_database_env_override_controls_ssl_require(self):
        internal_url = "postgresql://user:pass@db-nhtbf2qv4f.db.internal:5432/learndb"
        external_url = "postgresql://user:pass@ep-cool-host.us-east-2.aws.neon.tech:5432/learndb"

        with patch.dict(os.environ, {"LEARN_DATABASE_SSL_REQUIRE": "true"}, clear=True):
            cfg_internal_forced = _database_config_from_url(
                internal_url,
                ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
            )
        self.assertEqual(cfg_internal_forced.get("OPTIONS"), {"sslmode": "require"})

        with patch.dict(os.environ, {"LEARN_DATABASE_SSL_REQUIRE": "false"}, clear=True):
            cfg_external_disabled = _database_config_from_url(
                external_url,
                ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
            )
        self.assertNotIn("sslmode", cfg_external_disabled.get("OPTIONS", {}))

    def test_default_db_env_override_does_not_leak_to_learn_db(self):
        external_url = "postgresql://user:pass@ep-cool-host.us-east-2.aws.neon.tech:5432/learndb"
        with patch.dict(os.environ, {"DATABASE_SSL_REQUIRE": "false"}, clear=True):
            self.assertTrue(
                _should_require_db_ssl(
                    external_url,
                    ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
                )
            )

    def test_sqlite_url_never_forces_ssl_require(self):
        with patch.dict(os.environ, {"LEARN_DATABASE_SSL_REQUIRE": "true"}, clear=True):
            cfg = _database_config_from_url(
                "sqlite:///tmp/learn.sqlite3",
                ssl_require_env="LEARN_DATABASE_SSL_REQUIRE",
            )
        self.assertNotIn("sslmode", cfg.get("OPTIONS", {}))


# app/reset_database.py

from app.core.database import engine


def reset_database():
    confirm = input(
        "\nWARNING: This will DELETE ALL application data.\n"
        "Type DELETE to continue: "
    )

    if confirm != "DELETE":
        print("Database reset cancelled.")
        return

    try:
        with engine.begin() as conn:

            # Get all tables in the current PostgreSQL schema,
            # except Alembic migration history.
            result = conn.exec_driver_sql("""
                SELECT tablename
                FROM pg_tables
                WHERE schemaname = current_schema()
                  AND tablename <> 'alembic_version'
            """)

            tables = [row[0] for row in result.fetchall()]

            if not tables:
                print("No application tables found.")
                return

            # Safely quote table names.
            preparer = conn.dialect.identifier_preparer

            quoted_tables = [
                preparer.quote(table)
                for table in tables
            ]

            table_list = ", ".join(quoted_tables)

            conn.exec_driver_sql(
                f"TRUNCATE TABLE {table_list} "
                "RESTART IDENTITY CASCADE"
            )

            print("\nDeleted tables:")
            for table in tables:
                print(f" - {table}")

        print("\nDatabase reset completed successfully!")

    except Exception as e:
        print(f"\nDatabase reset failed: {e}")
        raise


if __name__ == "__main__":
    reset_database()

import duckdb
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "credit_sim.db")

def get_connection():
    return duckdb.connect(DB_PATH)

def init_db():
    conn = get_connection()
    try:
        # Create tradelines table
        conn.execute("""
            CREATE TABLE IF NOT EXISTS tradelines (
                id INTEGER PRIMARY KEY,
                lender VARCHAR,
                type VARCHAR,
                credit_limit DOUBLE,
                current_balance DOUBLE,
                apr DOUBLE
            )
        """)
        
        # Check if empty, then seed
        count = conn.execute("SELECT COUNT(*) FROM tradelines").fetchone()[0]
        if count == 0:
            seed_data = [
                (1, "Apex Card Platinum", "Credit Card", 150000.0, 45000.0, 19.99),
                (2, "Nova Retail Line", "Line of Credit", 50000.0, 35000.0, 24.99),
                (3, "Prime Visa Signature", "Credit Card", 200000.0, 20000.0, 14.99),
                (4, "Horizon Loan", "Personal Loan", 300000.0, 120000.0, 8.5)
            ]
            for row in seed_data:
                conn.execute("""
                    INSERT INTO tradelines (id, lender, type, credit_limit, current_balance, apr)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, row)
            print("Database seeded successfully with default tradelines.")
    finally:
        conn.close()

if __name__ == "__main__":
    init_db()

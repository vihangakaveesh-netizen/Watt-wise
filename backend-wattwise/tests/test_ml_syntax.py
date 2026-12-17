import ast
import unittest
from pathlib import Path


class MLServiceSyntaxTest(unittest.TestCase):
    def test_ml_service_parses_and_defines_endpoints(self) -> None:
        src_path = Path(__file__).resolve().parents[1] / "src" / "services" / "ml_service.py"
        tree = ast.parse(src_path.read_text(encoding="utf-8"))
        func_names = {node.name for node in ast.walk(tree) if isinstance(node, ast.FunctionDef)}
        self.assertIn("health", func_names)
        self.assertIn("predict_usage", func_names)
        self.assertIn("recommend_budget", func_names)
        self.assertIn("simulate_tariff", func_names)
        self.assertIn("compute_bill_lkr", func_names)

    def test_progressive_tariff_monotonicity(self) -> None:
        src_path = Path(__file__).resolve().parents[1] / "src" / "services" / "ml_service.py"
        tree = ast.parse(src_path.read_text(encoding="utf-8"))
        fn_node = next(
            n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "compute_bill_lkr"
        )
        ns: dict = {}
        exec(compile(ast.Module(body=[fn_node], type_ignores=[]), "<tariff>", "exec"), ns)
        calc = ns["compute_bill_lkr"]
        self.assertLess(calc(30), calc(75))
        self.assertLess(calc(75), calc(150))
        self.assertLess(calc(150), calc(220))


if __name__ == "__main__":
    unittest.main()

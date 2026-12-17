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


if __name__ == "__main__":
    unittest.main()

output "alb_dns_name" {
  description = "Public DNS name of the Application Load Balancer (Express API)."
  value       = aws_lb.app.dns_name
}

output "ecr_api_repository_url" {
  description = "ECR repository URL for the Express API image."
  value       = aws_ecr_repository.api.repository_url
}

output "ecr_ml_repository_url" {
  description = "ECR repository URL for the FastAPI ML image."
  value       = aws_ecr_repository.ml.repository_url
}

output "ecs_cluster_name" {
  description = "Name of the ECS cluster."
  value       = aws_ecs_cluster.main.name
}

output "ml_service_url" {
  description = "Private service-discovery URL the API uses to reach the ML service."
  value       = local.ml_service_url
}

output "secret_arn" {
  description = "ARN of the Secrets Manager secret holding runtime secrets."
  value       = aws_secretsmanager_secret.app.arn
}

output "api_log_group_name" {
  description = "CloudWatch log group for the API containers."
  value       = aws_cloudwatch_log_group.api.name
}

output "ml_log_group_name" {
  description = "CloudWatch log group for the ML containers."
  value       = aws_cloudwatch_log_group.ml.name
}

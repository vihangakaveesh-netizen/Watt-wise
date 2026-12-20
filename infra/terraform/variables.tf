variable "aws_region" {
  description = "AWS region for the reference deployment."
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Name prefix applied to every resource."
  type        = string
  default     = "wattwise"
}

variable "environment" {
  description = "Deployment environment label (for tags)."
  type        = string
  default     = "demo"
}

variable "vpc_cidr" {
  description = "CIDR block of the VPC."
  type        = string
  default     = "10.30.0.0/16"
}

variable "az_count" {
  description = "Number of Availability Zones to span (min 2 for the ALB)."
  type        = number
  default     = 2

  validation {
    condition     = var.az_count >= 2 && var.az_count <= 3
    error_message = "az_count must be 2 or 3."
  }
}

variable "api_port" {
  description = "Port the Express API container listens on."
  type        = number
  default     = 5000
}

variable "ml_port" {
  description = "Port the FastAPI ML container listens on."
  type        = number
  default     = 8001
}

variable "health_check_path" {
  description = "ALB target group health check path for the Express API."
  type        = string
  default     = "/health"
}

variable "image_tag" {
  description = "Image tag in ECR to deploy for both services."
  type        = string
  default     = "latest"
}

variable "api_cpu" {
  description = "Fargate CPU units for the API task."
  type        = number
  default     = 256
}

variable "api_memory" {
  description = "Fargate memory (MiB) for the API task."
  type        = number
  default     = 512
}

variable "ml_cpu" {
  description = "Fargate CPU units for the ML task."
  type        = number
  default     = 512
}

variable "ml_memory" {
  description = "Fargate memory (MiB) for the ML task (scikit-learn needs more headroom)."
  type        = number
  default     = 1024
}

variable "desired_count" {
  description = "Number of running tasks per service."
  type        = number
  default     = 1
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention in days."
  type        = number
  default     = 14
}

variable "secret_keys" {
  description = "Keys stored in the Secrets Manager JSON secret and injected into the API container. Values are set out-of-band, never in Terraform."
  type        = list(string)
  default     = ["MONGO_URI", "JWT_SECRET"]
}

variable "api_environment" {
  description = "Non-secret environment variables for the API container. ML_SERVICE_URL is added automatically."
  type        = map(string)
  default = {
    NODE_ENV = "production"
  }
}

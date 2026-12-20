# WattWise: AWS Terraform Reference Blueprint

AWS reference IaC (CLF-C02 study aligned) for the two WattWise backend services. The **live demo runs at $0 on Render + Vercel + MongoDB Atlas M0**. This blueprint shows how the same containers would run on AWS. It is not applied for the live demo.

## Architecture

```mermaid
flowchart LR
  U[User / Vercel SPA] -->|HTTP :80| ALB[Application Load Balancer]
  subgraph VPC[VPC 10.30.0.0/16]
    subgraph Public[Public subnets]
      ALB
      NAT[NAT Gateway]
    end
    subgraph Private[Private subnets]
      API[ECS Fargate: Express API :5000]
      ML[ECS Fargate: FastAPI ML :8001]
    end
    CM[Cloud Map<br/>ml.wattwise.local]
  end
  ALB -->|/health + traffic| API
  API -->|ML_SERVICE_URL| CM --> ML
  ECR[(ECR api + ml)] -->|image pull| API
  ECR -->|image pull| ML
  SM[(Secrets Manager<br/>MONGO_URI, JWT_SECRET)] -->|inject at start| API
  API -->|logs| CW[CloudWatch Logs]
  ML -->|logs| CW
  API -->|egress via NAT| NAT --> Atlas[(MongoDB Atlas)]
```

## Resources

| Service | Terraform resources |
|---|---|
| VPC | `aws_vpc`, public and private subnets, IGW, single NAT, route tables |
| ECR | Two repositories (`wattwise-api`, `wattwise-ml`), lifecycle policies, scan on push |
| ALB | `aws_lb`, target group (IP type, health check `/health`), HTTP listener to the API |
| ECS Fargate | Cluster (Container Insights), two task definitions, two services in private subnets |
| Cloud Map | Private DNS namespace so the API calls the ML service at `ml.wattwise.local:8001` |
| Secrets Manager | `aws_secretsmanager_secret` (container only, value set out-of-band) |
| CloudWatch | Log groups `/ecs/wattwise-api` and `/ecs/wattwise-ml` with retention |
| IAM | Task execution role (managed policy + `GetSecretValue` on one secret) |

The ML service has no public listener. Its security group accepts traffic only from the API security group.

## Usage

```bash
cd infra/terraform
terraform init
terraform fmt -check
terraform validate
terraform plan
```

Applying creates billable resources (NAT gateway and ALB are not free tier). Run `terraform destroy` afterwards.

After `apply`, set the secret value (never put it in Terraform or Git):

```bash
aws secretsmanager put-secret-value \
  --secret-id wattwise/app \
  --secret-string '{"MONGO_URI":"<atlas-uri>","JWT_SECRET":"<random-string>"}'
```

Then push the API and ML images to the two ECR repository URLs in the outputs and force a new deployment of each service.

## Notes

- HTTP only on port 80. A production setup adds an ACM certificate and an HTTPS listener.
- One NAT gateway keeps cost down. Use one per AZ for high availability.
- No secrets are stored in this directory. State is local by default; use an S3 backend for team use.

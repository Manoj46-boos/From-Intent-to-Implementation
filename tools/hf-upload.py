#!/usr/bin/env python3
"""
hf-upload.py — save the finished render to Hugging Face (U1's last step).

Free tools only: huggingface_hub (preinstalled on Kaggle images). The token
comes from the environment (HF_TOKEN) — never from a CLI argument, so it
never lands in shell history or logs.

Usage:
  HF_TOKEN=hf_xxx python3 tools/hf-upload.py film.mp4 \
      --repo Manoj46-boos/estate-ledger-renders \
      --path-in-repo episode-5/film.mp4
"""
import argparse
import os
import sys


def main() -> int:
    ap = argparse.ArgumentParser(description="Upload a render to the Hugging Face Hub")
    ap.add_argument("file", help="the video file to upload")
    ap.add_argument("--repo", required=True, help="HF repo id, e.g. user/renders")
    ap.add_argument("--path-in-repo", required=True, help="path inside the repo")
    ap.add_argument("--repo-type", default="dataset", choices=["dataset", "model", "space"])
    args = ap.parse_args()

    token = os.environ.get("HF_TOKEN")
    if not token:
        print("ERROR: set HF_TOKEN in the environment (never pass tokens as arguments)")
        return 1
    if not os.path.exists(args.file):
        print(f"ERROR: no such file: {args.file}")
        return 1

    from huggingface_hub import HfApi

    api = HfApi(token=token)
    api.create_repo(repo_id=args.repo, repo_type=args.repo_type, exist_ok=True)
    api.upload_file(
        path_or_fileobj=args.file,
        path_in_repo=args.path_in_repo,
        repo_id=args.repo,
        repo_type=args.repo_type,
    )
    url = f"https://huggingface.co/{'datasets/' if args.repo_type == 'dataset' else ''}{args.repo}/blob/main/{args.path_in_repo}"
    print(f"uploaded → {url}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

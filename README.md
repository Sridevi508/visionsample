echo "# visionsample" >> README.md
git init
git add README.md
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/Sridevi508/visionsample.git
git push -u origin main

git checkout -b dev
git push -u origin dev

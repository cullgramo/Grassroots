# When a change breaks something

## The website (about 2 minutes)

1. On GitHub: **Actions**, **Deploy web**. Open the last run from before the problem and copy the **Version id** from
   its summary.
2. **Actions**, **Roll back the website**, **Run workflow**, paste the id, **Run workflow**. It puts that version back
   and checks that the live site works.
3. Undo the change itself, or the next merge publishes it again: open the merged pull request, press **Revert**, and
   merge the pull request that makes.

Versions published before this was added have no id in their summary. Find them on expo.dev: the Grassroots project,
**Hosting**, **Deployments**.

## The database

A roll back of the website does not undo a database change. The files in `supabase/migrations` add to the database and
don't remove columns the older website uses, so an older website keeps working. Keep it that way: remove something from
the database only after the website that used it has been replaced.

There are no backups of the database to go back to (see `docs/launch-checklist.md`). Fixtures come back by themselves on
the next collector run. Accounts, club claims, reports and counts do not.

## The collector

Revert the pull request, then **Actions**, **Collect fixtures**, **Run workflow**.

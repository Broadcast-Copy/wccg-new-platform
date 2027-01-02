"""Rows as the Library's as-run report writes them. Run: python supabase/tests/push_song_airings_test.py"""
import importlib.util
import pathlib

path = pathlib.Path(__file__).parents[2] / "scripts" / "push-song-airings.py"
spec = importlib.util.spec_from_file_location("push_song_airings", path)
job = importlib.util.module_from_spec(spec)
spec.loader.exec_module(job)

HEAD = "date,time,hour,type,cart,title,artist_or_advertiser,length,length_sec,length_basis,ended,on_air,library_length,path,pos,file,multicut,next_audio_after_sweeper,next_music_category,category_basis,placement_evidence,note,day_status,caveat\n"
TAIL = ',log,1,x.wav,,,,,,,{},"Lengths are inferred, so approximate."\n'
DAY = "2027-01-01"


def sheet(*rows, status="complete"):
    return HEAD + "".join(r + TAIL.format(status) for r in rows)


SONG = DAY + ",02:21:46,2,MUSIC,14704,Might Just,Ella Mai,3:41,220.8,inferred,next-start,YES,3:44"
rows, gaps = job.parse(sheet(
    SONG,
    DAY + ",05:43:52,5,MUSIC,14920,Dont Chart (Clean),Cardi B,0:03,3.2,inferred,next-start,YES,2:44",
    DAY + ",00:19:43,0,SPOT,396,396,NC Clean Energy,0:31,30.5,inferred,next-start,YES,0:31",
    DAY + ",17:55:13,17,MUSIC,14562,Shabang,Drake,2:57,176.9,inferred,next-start,MUTED,3:09",
    DAY + ",18:00:00,18,MUSIC,71405,Show part,,9:00,540,inferred,next-start,YES,9:00",
    DAY + ",06:00:03,6,NETWORK-ON,,Young Joc ON,,,,,,,",
), DAY)
assert [r["cart"] for r in rows] == [14704, 14920], rows
assert rows[0] == {"aired_at": "02:21:46", "cart": 14704, "artist": "Ella Mai", "title": "Might Just", "seconds": 220}
assert rows[1]["seconds"] == 3 and gaps is False
assert job.parse(sheet(SONG, status="gaps-named"), DAY)[1] is True
assert job.parse(sheet(SONG, status="open"), DAY) is None
assert job.parse(sheet(DAY + ",,,NO RECORD,,,,,,,,,", status="no-record"), DAY) is None
assert job.parse(HEAD, DAY) is None
try:
    job.parse(sheet(SONG), "2027-01-02")
    raise SystemExit("a row from another day was accepted")
except ValueError:
    pass
print("push-song-airings: all checks passed")

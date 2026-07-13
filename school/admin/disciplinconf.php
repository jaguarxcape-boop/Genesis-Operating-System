<?php
	include_once("../connections/connection.php");	
		
		//get form data
		$studid = $_POST['studid'];
		$cid = $_POST['cid'];
		$punish = $_POST['punish'];
		$reason = $_POST['reason'];
		$remarks = $_POST['remark'];
		$fdate = $_POST['fdate'];
		$fday = substr($fdate,3,2);
		$fmonth = substr($fdate,0,2);
		$fyear = substr($fdate,6,4);
		$pdate = $fyear.'-'.$fmonth.'-'.$fday;
		//current session
	 $qu_current_session = mysql_query("SELECT * from schoolassess.current_session");
	 $rw_session = mysql_fetch_assoc($qu_current_session);
	 $csession = $rw_session['session'];
	
		$query = mysql_query("insert into schoolinfo.disciplanary
			(studid, cid, pid, rid, mkid, session, pdate)
			values('$studid','$cid','$punish','$reason','$remarks', '$csession', '$pdate')") or die(mysql_error());

       echo "<br>Student's Punishment record updated successfully<br>";
	   
		mysql_close($schoolcon); 
	   
         header("Location: disciplin1.php");
 
			
	
	
?>

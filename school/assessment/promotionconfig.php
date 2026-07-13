<?php
include_once("../connections/connection.php");
	
	//get form varaibles
	$studid = $_POST['studid'];
	$csession = $_POST['session'];
	$class = $_POST['class'];
	
	$attitude = $_POST['attitude'];
	$conduct = $_POST['conduct'];
	$interest = $_POST['interest'];
	$teacher = $_POST['teacher'];
	$prom_class = trim($_POST['promot']);
	$attendance_in = $_POST['attendance']; 
	$clf = $_POST['cd'];
	
	$year = substr($csession,0,4);
	$term = substr($csession,4,1); 
	/// get level id
	
	$qu_level = mysql_query("SELECT cid, class, levelid from schoolinfo.class WHERE cid = '$prom_class'");
	$rw_level = mysql_fetch_array($qu_level);
	
	$level = $rw_level['levelid'];
	
	$query_check = mysql_query("SELECT * from schoolassess.teacher_remarks
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
	
	if(mysql_num_rows($query_check)==1)
	{
	$query_update = mysql_query("UPDATE schoolassess.teacher_remarks
							set attendace_in = '$attendance_in', attid ='$attitude', conid = '$conduct',
							inid = '$interest',thid = '$teacher', promot = '$prom_class'
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
							
	/*$query_update = mysql_query("UPDATE schoolassess.teacher_remarks
							set promot = '$prom_class', 
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());*/
	}
	else
	{
		$query_insert = mysql_query("insert into schoolassess.teacher_remarks
								(studid, session, cid, attendace_in, attid, conid, inid,thid, promot)
								values('$studid','$csession','$class','$attendance_in','$attitude','$conduct',
								'$interest','$teacher','$prom_class')") or die(mysql_error());
	
	
	}
	
		if(($prom_class ==0) ||($prom_class == '19') ||($prom_class == ''))
		{
			echo "";
		}
		else
		{
			$qu_promotion = mysql_query("UPDATE schoolinfo.student_tb
										set class = '$prom_class', levelid = '$level'
										WHERE studid = '$studid'") or die(mysql_error());
		}
	
		//mysql_close($schoolcon);
		
		//move to promotion page
		header("Location: promotion.php?session=$csession&class=$class&classgt1=$clf&send=send");
	
?>
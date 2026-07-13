<?php
include_once("../connections/connection.php");	
	$class = $_POST['class'];
	$studid = $_POST['studid'];
	$subj = $_POST['subj'];
	

	
		/// get current session
		$qusession = mysql_query("SELECT session from schoolassess.current_session");
		$rwsession = mysql_fetch_assoc($qusession);
		$csession = $rwsession['session'];
		
	
			//echo $insub . "  ". $instud;
	// insert students into assessment table
		$query_p_duplication = mysql_query("SELECT * from schoolassess.assessment 
											WHERE studid = '$studid' and session = '$csession' and code ='$subj'");
		if(mysql_num_rows($query_p_duplication) ==1)
		{
			echo "Student with id " . $studid . " assessment has already been added";
		}
		else
		{
	
	$quassessment = mysql_query("insert into schoolassess.assessment
								(studid, session, code,cid)
								values('$studid','$csession','$subj','$class')") or die(mysql_error());
								
					echo "Ghanaian language added successfully";
		}
		
	
	mysql_close($schoolcon);
	
	
	header("Location: glan1.php");
	?>	
<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Assessment</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
#footer_bottom,#header { background-color:#0CC; }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
     
      
  
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">MOCK SCORE  FORM</td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please select from the options in the combo boxes below</td> </tr>
      <form name="frm" action="ent_mork2.php" method="post">
                                                            
        <tr>
          <td width="16%" align="center" class="gred"><strong>Term </strong></td> <td colspan="2">
      <select name="session" required= "required">
      		<option value=""> -- Term --</option>
         <?php
		 $qu_session = mysql_query("SELECT distinct(session) as css from schoolassess.mork_headp
									ORDER BY session desc ");
			while($rw_sess = mysql_fetch_array($qu_session))
			{
		 ?>
            <option value="<?php echo $rw_sess['css']; ?>" > <?php echo $rw_sess['css']; ?> </option>
            <?php
			}
			?>
      </select>
&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;       &nbsp; <strong>Form
&nbsp;&nbsp;&nbsp;       &nbsp; </strong>
<select name="class" required = "required">
  <option value=""> --- Select Form ---</option>
  <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class where cid != 19 order by  class ");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
  <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
  <?php
			
					}
			?>
</select> 
     &nbsp; &nbsp;
     <strong>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;       &nbsp;</strong></td></tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>           
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                            </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                  
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>